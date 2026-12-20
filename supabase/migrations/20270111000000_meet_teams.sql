-- Teams separate from clubs (Roster's teams): a meet can have its own teams, e.g. state teams at a national
-- championship, and score by them instead of by clubs.
--   competition_teams  a meet's teams; women's and men's teams take only women or men, mixed teams anyone.
--   team_members       which team an athlete competes for at this meet: at most one team per athlete per meet.
--   competitions.score_by  'clubs' (default, as before) or 'teams'.
-- Anyone who may see the meet sees its teams and members (team standings are public); its managers keep them.
-- competition_scoring returns the meet team in its club column when the meet scores by teams: an athlete in no team
-- scores for nobody, and a relay scores for a team only when all four runners are in it (as with clubs).

alter table public.competitions add column score_by text not null default 'clubs' check (score_by in ('clubs', 'teams'));
grant update (score_by) on public.competitions to authenticated;

create table public.competition_teams (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  sex public.event_sex not null,
  created_at timestamptz not null default now(),
  constraint competition_teams_name_unique unique (competition_id, name),
  constraint competition_teams_competition_id unique (competition_id, id)
);

create table public.team_members (
  competition_id uuid not null,
  team_id uuid not null,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (competition_id, athlete_id),
  constraint team_members_team foreign key (competition_id, team_id)
    references public.competition_teams (competition_id, id) on delete cascade
);

create index team_members_team_idx on public.team_members (team_id);
create index team_members_athlete_idx on public.team_members (athlete_id);

-- A member is an athlete of the meet's organization who fits the team's gender.
create function private.guard_team_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  a record;
begin
  select tm.sex, c.organization_id into t
    from public.competition_teams tm join public.competitions c on c.id = tm.competition_id
    where tm.id = new.team_id and tm.competition_id = new.competition_id;
  select ath.organization_id, ath.sex into a from public.athletes ath where ath.id = new.athlete_id;
  if a.organization_id is distinct from t.organization_id then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;
  if (t.sex = 'women' and a.sex <> 'female') or (t.sex = 'men' and a.sex <> 'male') then
    raise exception 'wrong_sex_for_team' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_team_member() from public;

create trigger team_members_guard before insert or update on public.team_members
  for each row execute function private.guard_team_member();
create trigger competition_teams_audit after insert or update or delete on public.competition_teams
  for each row execute function private.audit_row();
create trigger team_members_audit after insert or update or delete on public.team_members
  for each row execute function private.audit_row();

alter table public.competition_teams enable row level security;
alter table public.team_members enable row level security;
revoke all on public.competition_teams, public.team_members from anon, authenticated;
grant select on public.competition_teams, public.team_members to anon, authenticated;
-- A team's gender is fixed once made, so its members always fit it; only the name can change.
grant insert (competition_id, name, sex), update (name), delete on public.competition_teams to authenticated;
grant insert (competition_id, team_id, athlete_id), update (team_id), delete on public.team_members to authenticated;

create policy "competition_teams: whoever sees the competition sees them"
  on public.competition_teams for select to anon, authenticated using (private.can_view_competition(competition_id));
create policy "competition_teams: managers add them"
  on public.competition_teams for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "competition_teams: managers rename them"
  on public.competition_teams for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "competition_teams: managers remove them"
  on public.competition_teams for delete to authenticated using (private.can_manage_competition(competition_id));

create policy "team_members: whoever sees the competition sees them"
  on public.team_members for select to anon, authenticated using (private.can_view_competition(competition_id));
create policy "team_members: managers add them"
  on public.team_members for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "team_members: managers move them"
  on public.team_members for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "team_members: managers remove them"
  on public.team_members for delete to authenticated using (private.can_manage_competition(competition_id));

-- Same as in 20270104000000_field_attempts except the club and team_name columns when the meet scores by teams.
create or replace function public.competition_scoring(p_competition uuid)
returns table (
  round_id uuid, event_code text, event_name text, sex public.event_sex, age_group text, age_group_order smallint,
  result_type public.result_type, relay boolean, entry_id uuid, athlete_id uuid, first_name text, last_name text,
  country_code text, club text, team_name text, status public.result_status, mark integer, tiebreak integer[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, d.code, d.name, ce.sex, g.name, g.sort_order, d.result_type, d.category = 'relay',
    en.id, ath.id, ath.first_name, ath.last_name, ath.country_code,
    case
      when comp.score_by = 'teams' and d.category = 'relay' then (
        select min(t2.name)
        from public.relay_members m
        left join public.team_members tm2 on tm2.competition_id = comp.id and tm2.athlete_id = m.athlete_id
        left join public.competition_teams t2 on t2.id = tm2.team_id
        where m.entry_id = en.id and m.leg <= 4
        having count(distinct tm2.team_id) = 1 and bool_and(tm2.team_id is not null)
      )
      when comp.score_by = 'teams' then mt.name
      when d.category = 'relay' then (
        select min(c2.name)
        from public.relay_members m
        join public.athletes a2 on a2.id = m.athlete_id
        left join public.clubs c2 on c2.id = a2.club_id
        where m.entry_id = en.id and m.leg <= 4
        having count(distinct a2.club_id) = 1 and bool_and(a2.club_id is not null)
      )
      else cl.name
    end,
    -- A relay of mixed clubs scores under its own name; with meet teams it scores for nobody.
    case when comp.score_by = 'teams' then null else en.team_name end,
    cr.status, cr.mark, cr.tiebreak
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.competitions comp on comp.id = ce.competition_id
  join public.event_definitions d on d.code = ce.event_code
  left join public.age_groups g on g.id = ce.age_group_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.team_members tm on tm.competition_id = comp.id and tm.athlete_id = ath.id
  left join public.competition_teams mt on mt.id = tm.team_id
  join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where ce.competition_id = p_competition
    and r.kind = 'final'
    and en.status <> 'scratched'
    and private.can_view_event(ce.id)
    and not exists (
      select 1 from public.heats h2
      where h2.event_round_id = r.id
        and not exists (select 1 from public.heat_approvals ap where ap.heat_id = h2.id and ap.revoked_at is null)
    );
$$;

revoke all on function public.competition_scoring(uuid) from public;
grant execute on function public.competition_scoring(uuid) to anon, authenticated;
