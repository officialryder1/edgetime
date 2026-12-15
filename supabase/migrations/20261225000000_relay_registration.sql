-- Coaches ask to enter relay teams (relays, part 2).
-- A team request is a registration with team_name and team_members (4 to 6 of the coach's own athletes, legs 1 to 4
-- in running order, then reserves) instead of managed_athlete_id. register_relay_team() checks it like
-- register_for_events() checks single requests. Accepting (decide_registration) creates each runner's registry
-- athlete once per organization, the team entry and its relay_members, so the relay guard checks everything again.

------------------------------------------------------------------------------------------
-- Team requests
------------------------------------------------------------------------------------------
alter table public.registrations
  add column team_name text check (team_name is null or char_length(btrim(team_name)) between 1 and 60),
  add column team_members uuid[] check (team_members is null or cardinality(team_members) between 4 and 6);
alter table public.registrations
  add constraint registrations_team check (
    (team_name is null) = (team_members is null) and (team_name is null or managed_athlete_id is null)
  );
-- A coach may ask for several teams in one relay (A and B teams), one request per team name.
alter table public.registrations drop constraint registrations_unique;
alter table public.registrations
  add constraint registrations_unique unique nulls not distinct (competition_event_id, user_id, managed_athlete_id, team_name);

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
-- The organization's registry athlete for an account holder (p_managed null) or one of a coach's athletes,
-- created on first acceptance.
create function private.registry_athlete(p_org uuid, p_user uuid, p_managed uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  athlete uuid;
  ap record;
begin
  if p_managed is not null then
    select a.id into athlete from public.athletes a where a.organization_id = p_org and a.managed_athlete_id = p_managed;
    select m.first_name, m.last_name, m.sex, m.date_of_birth, m.club, m.country_code into ap
      from public.managed_athletes m where m.id = p_managed;
  else
    select a.id into athlete from public.athletes a where a.organization_id = p_org and a.user_id = p_user;
    select p.first_name, p.last_name, p.sex, p.date_of_birth, p.club, p.country_code into ap
      from public.athlete_profiles p where p.user_id = p_user;
  end if;
  if athlete is null then
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, country_code, club_id,
                                 user_id, managed_athlete_id, created_by)
      values (
        p_org, btrim(ap.first_name), btrim(ap.last_name), ap.sex, ap.date_of_birth, ap.country_code,
        (select cl.id from public.clubs cl where cl.organization_id = p_org and lower(cl.name) = lower(btrim(ap.club)) limit 1),
        case when p_managed is null then p_user end, p_managed, (select auth.uid())
      )
      returning id into athlete;
  end if;
  return athlete;
end;
$$;

revoke all on function private.registry_athlete(uuid, uuid, uuid) from public;

-- The signed-in coach asks to enter a team of their athletes in a relay. Returns the request's id.
create function public.register_relay_team(p_competition uuid, p_event uuid, p_team_name text, p_athletes uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c record;
  ev record;
  name text := btrim(coalesce(p_team_name, ''));
  n integer := coalesce(cardinality(p_athletes), 0);
  m record;
  problem text;
  women integer := 0;
  req uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if not exists (select 1 from public.athlete_profiles ap where ap.user_id = me) then
    raise exception 'profile_required' using errcode = '23514';
  end if;
  select comp.status, comp.starts_at, comp.entries_close_at into c from public.competitions comp where comp.id = p_competition;
  if not found or c.status <> 'published' or not private.can_view_competition(p_competition) then
    raise exception 'competition_not_open' using errcode = '23514';
  end if;
  if now() >= coalesce(c.entries_close_at, c.starts_at) then
    raise exception 'registration_closed' using errcode = '23514';
  end if;
  select e.sex into ev from public.competition_events e join public.event_definitions d on d.code = e.event_code
    where e.id = p_event and e.competition_id = p_competition and d.category = 'relay';
  if not found then raise exception 'not_a_relay' using errcode = '23514'; end if;
  if char_length(name) not between 1 and 60 then raise exception 'team_name_required' using errcode = '23514'; end if;
  if n not between 4 and 6 or array_position(p_athletes, null) is not null then
    raise exception 'four_to_six_runners' using errcode = '23514';
  end if;
  if (select count(distinct x) from unnest(p_athletes) x) <> n then
    raise exception 'runner_twice' using errcode = '23514';
  end if;

  for i in 1 .. n loop
    select ma.sex, ma.date_of_birth into m from public.managed_athletes ma where ma.id = p_athletes[i] and ma.manager_id = me;
    if not found then raise exception 'athlete_not_yours' using errcode = '42501'; end if;
    problem := private.entry_problem(p_event, m.sex, m.date_of_birth, true);
    if problem is not null then raise exception 'runner_%', problem using errcode = '23514'; end if;
    if i <= 4 and m.sex = 'female' then women := women + 1; end if;
  end loop;
  if ev.sex = 'mixed' and women <> 2 then raise exception 'mixed_two_each' using errcode = '23514'; end if;

  if exists (select 1 from public.registrations r
             where r.competition_event_id = p_event and r.user_id = me and r.status <> 'declined'
               and lower(btrim(r.team_name)) = lower(name)) then
    raise exception 'team_already_asked' using errcode = '23514';
  end if;
  if exists (select 1 from public.registrations r
             where r.competition_event_id = p_event and r.user_id = me and r.status <> 'declined'
               and r.team_members && p_athletes) then
    raise exception 'already_in_another_team' using errcode = '23514';
  end if;

  -- Asking again after a decline replaces the declined request.
  delete from public.registrations r
    where r.competition_event_id = p_event and r.user_id = me and r.status = 'declined' and lower(btrim(r.team_name)) = lower(name);
  insert into public.registrations (competition_id, competition_event_id, user_id, team_name, team_members)
    values (p_competition, p_event, me, name, p_athletes)
    returning registrations.id into req;
  return req;
end;
$$;

revoke all on function public.register_relay_team(uuid, uuid, text, uuid[]) from public, anon;
grant execute on function public.register_relay_team(uuid, uuid, text, uuid[]) to authenticated;

-- A competition manager accepts or declines a pending request: one athlete, or a coach's team.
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
  end if;

  update public.registrations
    set status = 'accepted', note = null, entry_id = entry, decided_by = (select auth.uid())
    where id = p_id;
end;
$$;

-- A coach's team requests do not lock the coach's own details...
create or replace function private.lock_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.first_name, new.last_name, new.sex, new.date_of_birth) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth)
     and exists (select 1 from public.registrations r
                 where r.user_id = old.user_id and r.managed_athlete_id is null and r.team_name is null
                   and r.status in ('pending', 'accepted')) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- ...but they lock each runner's, as a single request does.
create or replace function private.lock_managed_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.first_name, new.last_name, new.sex, new.date_of_birth) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth)
     and exists (select 1 from public.registrations r
                 where (r.managed_athlete_id = old.id or old.id = any(r.team_members)) and r.status in ('pending', 'accepted')) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
drop policy "managed_athletes: coaches remove their own without open requests" on public.managed_athletes;
create policy "managed_athletes: coaches remove their own without open requests"
  on public.managed_athletes for delete to authenticated
  using (manager_id = (select auth.uid()) and not exists (
    select 1 from public.registrations r
    where (r.managed_athlete_id = managed_athletes.id or managed_athletes.id = any(r.team_members))
      and r.status in ('pending', 'accepted')
  ));

drop policy "managed_athletes: organizers see those entered in their competitions" on public.managed_athletes;
create policy "managed_athletes: organizers see those entered in their competitions"
  on public.managed_athletes for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where (r.managed_athlete_id = managed_athletes.id or managed_athletes.id = any(r.team_members))
      and private.can_manage_competition(r.competition_id)
  ));

-- A coach's team request shows the organizer the runners, not the coach's own details.
drop policy "athlete_profiles: organizers see those who asked to enter their competitions" on public.athlete_profiles;
create policy "athlete_profiles: organizers see those who asked to enter their competitions"
  on public.athlete_profiles for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.user_id = athlete_profiles.user_id and r.managed_athlete_id is null and r.team_name is null
      and private.can_manage_competition(r.competition_id)
  ));
