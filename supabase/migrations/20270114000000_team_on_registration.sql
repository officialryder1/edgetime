-- Teams option B: an athlete, or their coach, picks one of the meet's teams when asking to enter.
--   registrations.meet_team_id  the team asked for; every pending request of that athlete in the meet takes the
--                               latest pick. Removing the team clears it.
-- register_for_events() gains p_team and checks the team is this meet's and fits the athlete's gender.
-- decide_registration() puts the accepted athlete in that team, unless the organizer already put them in one
-- (the organizer's Teams tab always wins and can move them later). Relay team requests carry no team.

alter table public.registrations
  add column meet_team_id uuid,
  add constraint registrations_meet_team foreign key (competition_id, meet_team_id)
    references public.competition_teams (competition_id, id) on delete set null (meet_team_id);
create index registrations_meet_team_idx on public.registrations (meet_team_id);

drop function public.register_for_events(uuid, uuid[], uuid);

-- The signed-in account asks to enter events, for itself (p_athlete null) or for one of its athletes, optionally for
-- one of the meet's teams. Returns how many new requests were made.
create function public.register_for_events(p_competition uuid, p_events uuid[], p_athlete uuid default null, p_team uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p record;
  c record;
  t record;
  ev uuid;
  problem text;
  added integer := 0;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  -- Everyone on the public site has a profile (it holds the accepted terms), coaches included.
  select ap.sex, ap.date_of_birth into p from public.athlete_profiles ap where ap.user_id = me;
  if not found then raise exception 'profile_required' using errcode = '23514'; end if;
  if p_athlete is not null then
    select m.sex, m.date_of_birth into p from public.managed_athletes m where m.id = p_athlete and m.manager_id = me;
    if not found then raise exception 'athlete_not_yours' using errcode = '42501'; end if;
  end if;

  select comp.status, comp.starts_at, comp.entries_close_at into c from public.competitions comp where comp.id = p_competition;
  if not found or c.status <> 'published' or not private.can_view_competition(p_competition) then
    raise exception 'competition_not_open' using errcode = '23514';
  end if;
  if now() >= coalesce(c.entries_close_at, c.starts_at) then
    raise exception 'registration_closed' using errcode = '23514';
  end if;
  if coalesce(cardinality(p_events), 0) = 0 or cardinality(p_events) > 50 then
    raise exception 'choose_events' using errcode = '23514';
  end if;
  if p_team is not null then
    select tm.sex into t from public.competition_teams tm where tm.id = p_team and tm.competition_id = p_competition;
    if not found then raise exception 'team_not_in_competition' using errcode = '23514'; end if;
    if (t.sex = 'women' and p.sex <> 'female') or (t.sex = 'men' and p.sex <> 'male') then
      raise exception 'wrong_sex_for_team' using errcode = '23514';
    end if;
  end if;

  foreach ev in array p_events loop
    if not exists (select 1 from public.competition_events e where e.id = ev and e.competition_id = p_competition) then
      raise exception 'event_not_in_competition' using errcode = '23514';
    end if;
    problem := private.entry_problem(ev, p.sex, p.date_of_birth);
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
    insert into public.registrations (competition_id, competition_event_id, user_id, managed_athlete_id, meet_team_id)
      values (p_competition, ev, me, p_athlete, p_team)
      on conflict on constraint registrations_unique do nothing;
    if found then added := added + 1; end if;
  end loop;
  -- The latest pick counts for all of this athlete's requests still waiting.
  if p_team is not null then
    update public.registrations r set meet_team_id = p_team
      where r.competition_id = p_competition and r.user_id = me and r.team_name is null and r.status = 'pending'
        and r.managed_athlete_id is not distinct from p_athlete;
  end if;
  return added;
end;
$$;

revoke all on function public.register_for_events(uuid, uuid[], uuid, uuid) from public, anon;
grant execute on function public.register_for_events(uuid, uuid[], uuid, uuid) to authenticated;

-- Same as in 20261225000000_relay_registration, plus the team asked for.
create or replace function public.decide_registration(p_id uuid, p_accept boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  org uuid;
  athlete uuid;
  entry uuid;
begin
  select reg.* into r from public.registrations reg where reg.id = p_id for update;
  if not found or not private.can_manage_competition(r.competition_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'already_decided' using errcode = '23514';
  end if;

  if not p_accept then
    update public.registrations
      set status = 'declined', note = nullif(btrim(p_note), ''), decided_by = (select auth.uid())
      where id = p_id;
    return;
  end if;

  select c.organization_id into org from public.competitions c where c.id = r.competition_id;
  if r.team_name is not null then
    begin
      insert into public.entries (competition_id, competition_event_id, team_name, created_by)
        values (r.competition_id, r.competition_event_id, r.team_name, (select auth.uid()))
        returning id into entry;
    exception when unique_violation then
      raise exception 'team_name_taken' using errcode = '23514';
    end;
    for i in 1 .. cardinality(r.team_members) loop
      insert into public.relay_members (entry_id, athlete_id, leg)
        values (entry, private.registry_athlete(org, r.user_id, r.team_members[i]), i);
    end loop;
  else
    athlete := private.registry_athlete(org, r.user_id, r.managed_athlete_id);
    insert into public.entries (competition_id, competition_event_id, athlete_id, created_by)
      values (r.competition_id, r.competition_event_id, athlete, (select auth.uid()))
      on conflict (competition_event_id, athlete_id) do nothing
      returning id into entry;
    if entry is null then
      select e.id into entry from public.entries e where e.competition_event_id = r.competition_event_id and e.athlete_id = athlete;
    end if;
    if r.meet_team_id is not null then
      insert into public.team_members (competition_id, team_id, athlete_id)
        values (r.competition_id, r.meet_team_id, athlete)
        on conflict (competition_id, athlete_id) do nothing;
    end if;
  end if;

  update public.registrations
    set status = 'accepted', note = null, entry_id = entry, decided_by = (select auth.uid())
    where id = p_id;
end;
$$;
