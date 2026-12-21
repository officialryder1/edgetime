-- Relay team requests carry a meet team too (teams option B for relays).
-- register_relay_team() and edit_relay_team() gain p_meet_team: one of the meet's teams that every runner fits
-- (a women's team takes only women, a men's team only men, a mixed team anyone). It is kept in
-- registrations.meet_team_id. Accepting the team (decide_registration) puts each runner in that meet team, unless the
-- organizer already put them in one.

drop function public.edit_relay_team(uuid, text, uuid[]);
drop function public.register_relay_team(uuid, uuid, text, uuid[]);

-- Same as in 20261225000000_relay_registration, plus the meet team.
create function public.register_relay_team(p_competition uuid, p_event uuid, p_team_name text, p_athletes uuid[], p_meet_team uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c record;
  ev record;
  t record;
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
  if p_meet_team is not null then
    select tm.sex into t from public.competition_teams tm where tm.id = p_meet_team and tm.competition_id = p_competition;
    if not found then raise exception 'team_not_in_competition' using errcode = '23514'; end if;
  end if;

  for i in 1 .. n loop
    select ma.sex, ma.date_of_birth into m from public.managed_athletes ma where ma.id = p_athletes[i] and ma.manager_id = me;
    if not found then raise exception 'athlete_not_yours' using errcode = '42501'; end if;
    problem := private.entry_problem(p_event, m.sex, m.date_of_birth, true);
    if problem is not null then raise exception 'runner_%', problem using errcode = '23514'; end if;
    if i <= 4 and m.sex = 'female' then women := women + 1; end if;
    if p_meet_team is not null and ((t.sex = 'women' and m.sex <> 'female') or (t.sex = 'men' and m.sex <> 'male')) then
      raise exception 'runner_wrong_sex_for_team' using errcode = '23514';
    end if;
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
  insert into public.registrations (competition_id, competition_event_id, user_id, team_name, team_members, meet_team_id)
    values (p_competition, p_event, me, name, p_athletes, p_meet_team)
    returning registrations.id into req;
  return req;
end;
$$;

revoke all on function public.register_relay_team(uuid, uuid, text, uuid[], uuid) from public, anon;
grant execute on function public.register_relay_team(uuid, uuid, text, uuid[], uuid) to authenticated;

-- Same as in 20270108000000_edit_relay_team, plus the meet team.
create function public.edit_relay_team(p_id uuid, p_team_name text, p_athletes uuid[], p_meet_team uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  select reg.competition_id, reg.competition_event_id into r
    from public.registrations reg
    where reg.id = p_id and reg.user_id = (select auth.uid()) and reg.status = 'pending' and reg.team_name is not null
    for update;
  if not found then raise exception 'not_editable' using errcode = '23514'; end if;
  delete from public.registrations where id = p_id;
  return public.register_relay_team(r.competition_id, r.competition_event_id, p_team_name, p_athletes, p_meet_team);
end;
$$;

revoke all on function public.edit_relay_team(uuid, text, uuid[], uuid) from public, anon;
grant execute on function public.edit_relay_team(uuid, text, uuid[], uuid) to authenticated;

-- Same as in 20270114000000_team_on_registration, plus each runner of an accepted relay team joins its meet team.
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
      athlete := private.registry_athlete(org, r.user_id, r.team_members[i]);
      insert into public.relay_members (entry_id, athlete_id, leg) values (entry, athlete, i);
      if r.meet_team_id is not null then
        insert into public.team_members (competition_id, team_id, athlete_id)
          values (r.competition_id, r.meet_team_id, athlete)
          on conflict (competition_id, athlete_id) do nothing;
      end if;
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
