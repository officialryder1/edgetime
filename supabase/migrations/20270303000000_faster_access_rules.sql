-- Same people see the same rows, but the check runs once per query instead of once per row (and per joined row).
-- Each list follows the function of the same meaning, which the write functions keep using; tests/076 compares them.

-- can_manage_competition()
create function private.managed_competitions() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select c.id from public.competitions c
  where (select private.is_platform_admin())
    or c.organization_id in (select r.organization_id from public.role_assignments r where r.user_id = (select auth.uid()) and r.role = 'org_admin')
    or c.id in (select r.competition_id from public.role_assignments r where r.user_id = (select auth.uid()) and r.role = 'competition_manager');
$$;

-- is_competition_staff()
create function private.staff_competitions() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select private.managed_competitions()
  union
  select r.competition_id from public.role_assignments r
  where r.user_id = (select auth.uid()) and r.competition_id is not null
    and r.role in ('results_official', 'referee', 'competition_viewer', 'check_in_official');
$$;

-- can_view_competition()
create function private.visible_competitions() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select c.id from public.competitions c join public.organizations o on o.id = c.organization_id
  where (c.status in ('published', 'cancelled') and c.published_at is not null and o.verified_at is not null)
    or c.organization_id in (select r.organization_id from public.role_assignments r where r.user_id = (select auth.uid()))
  union
  select private.staff_competitions();
$$;

-- is_round_staff()
create function private.staff_rounds() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select r.id from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
  where e.competition_id in (select private.staff_competitions());
$$;

-- can_enter_results()
create function private.result_rounds() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select r.id from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
  where e.competition_id in (select private.managed_competitions())
    or (e.competition_id in (select a.competition_id from public.role_assignments a
          where a.user_id = (select auth.uid()) and a.role in ('results_official', 'referee'))
        and private.has_event_role(e.id, array['results_official', 'referee']::public.app_role[]));
$$;

-- can_manage_org_athletes()
create function private.athlete_organizations() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select o.id from public.organizations o
  where (select private.is_platform_admin())
    or o.id in (select r.organization_id from public.role_assignments r where r.user_id = (select auth.uid()) and r.role = 'org_admin')
    or o.id in (select c.organization_id from public.role_assignments r join public.competitions c on c.id = r.competition_id
         where r.user_id = (select auth.uid()) and r.role = 'competition_manager');
$$;

revoke all on function private.managed_competitions(), private.staff_competitions(), private.visible_competitions(),
  private.staff_rounds(), private.result_rounds(), private.athlete_organizations() from public;
grant execute on function private.managed_competitions(), private.staff_competitions(), private.visible_competitions(),
  private.staff_rounds(), private.result_rounds(), private.athlete_organizations() to authenticated;
grant execute on function private.staff_competitions(), private.visible_competitions() to anon;

-- Managers are staff too, and so is everyone who enters results: one rule instead of two.
drop policy "entries: competition managers see them" on public.entries;
alter policy "entries: competition staff see them" on public.entries
  using (competition_id in (select private.staff_competitions()));
drop policy "bibs: competition managers see them" on public.bibs;
alter policy "bibs: competition staff see them" on public.bibs
  using (competition_id in (select private.staff_competitions()));
drop policy "relay_members: competition managers see them" on public.relay_members;
alter policy "relay_members: competition staff see them" on public.relay_members
  using (exists (select 1 from public.entries e where e.id = relay_members.entry_id and e.competition_id in (select private.staff_competitions())));
drop policy "heats: results staff see them" on public.heats;
alter policy "heats: competition staff see them" on public.heats
  using (event_round_id in (select private.staff_rounds()));
drop policy "heat_assignments: results staff see them" on public.heat_assignments;
alter policy "heat_assignments: competition staff see them" on public.heat_assignments
  using (event_round_id in (select private.staff_rounds()));
drop policy "result_revisions: results staff see them" on public.result_revisions;
alter policy "result_revisions: competition staff see them" on public.result_revisions
  using (event_round_id in (select private.staff_rounds()));
drop policy "heat_approvals: results staff see them" on public.heat_approvals;
alter policy "heat_approvals: competition staff see them" on public.heat_approvals
  using (event_round_id in (select private.staff_rounds()));
alter policy "heat_first_approvals: staff see them" on public.heat_first_approvals
  using (event_round_id in (select private.staff_rounds()));

alter policy "field_attempts: results staff see them" on public.field_attempts
  using (event_round_id in (select private.result_rounds()));
alter policy "result_extras: results staff see them" on public.result_extras
  using (event_round_id in (select private.result_rounds()));

alter policy "athletes: organizers see them" on public.athletes
  using (organization_id in (select private.athlete_organizations()));
alter policy "athletes: competition staff see those entered" on public.athletes
  using (exists (select 1 from public.entries e where e.athlete_id = athletes.id and e.competition_id in (select private.staff_competitions()))
    or exists (select 1 from public.relay_members m join public.entries e on e.id = m.entry_id
      where m.athlete_id = athletes.id and e.competition_id in (select private.staff_competitions())));
alter policy "clubs: organizers see them" on public.clubs
  using (organization_id in (select private.athlete_organizations()));
alter policy "clubs: competition staff see those of entered athletes" on public.clubs
  using (exists (select 1 from public.athletes a join public.entries e on e.athlete_id = a.id
      where a.club_id = clubs.id and e.competition_id in (select private.staff_competitions()))
    or exists (select 1 from public.athletes a join public.relay_members m on m.athlete_id = a.id join public.entries e on e.id = m.entry_id
      where a.club_id = clubs.id and e.competition_id in (select private.staff_competitions())));

alter policy "registrations: athletes see their own, managers those of their " on public.registrations
  using (user_id = (select auth.uid()) or competition_id in (select private.managed_competitions()));

alter policy "competition_events: visible with the competition" on public.competition_events
  using (competition_id in (select private.visible_competitions())
    and (not hidden or competition_id in (select private.staff_competitions())));
-- The event's own rule decides, hidden events included.
alter policy "event_rounds: visible with the competition" on public.event_rounds
  using (exists (select 1 from public.competition_events e where e.id = event_rounds.competition_event_id));
alter policy "age_groups: visible with the competition" on public.age_groups
  using (competition_id in (select private.visible_competitions()));
alter policy "competition_teams: whoever sees the competition sees them" on public.competition_teams
  using (competition_id in (select private.visible_competitions()));
alter policy "team_members: whoever sees the competition sees them" on public.team_members
  using (competition_id in (select private.visible_competitions()));
