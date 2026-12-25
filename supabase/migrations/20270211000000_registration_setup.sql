-- Registration settings, as on Roster. Per event: open or closed, a maximum, an entry standard (whole numbers like
-- results: milliseconds, centimetres or points). For the meet: which marks to ask for, and accepting by itself.
alter table public.competition_events
  add column entries_open boolean not null default true,
  add column max_entries integer check (max_entries between 1 and 9999),
  add column entry_standard integer check (entry_standard > 0);
grant update (entries_open, max_entries, entry_standard) on public.competition_events to authenticated;

alter table public.competitions
  add column ask_pb boolean not null default false,
  add column ask_sb boolean not null default false,
  add column ask_seed boolean not null default false,
  add column accept_automatically boolean not null default false;
grant update (ask_pb, ask_sb, ask_seed, accept_automatically) on public.competitions to authenticated;

-- What the athlete says; copied to the entry when accepted.
alter table public.registrations
  add column pb integer check (pb > 0),
  add column sb integer check (sb > 0),
  add column seed_mark text check (seed_mark ~ '^[0-9]{1,5}(:[0-9]{2}){0,2}(\.[0-9]{1,2})?$');

-- The better of personal and season best against the event's standard; true when the event has none.
create function private.meets_standard(p_event uuid, p_pb integer, p_sb integer)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select e.entry_standard is null or coalesce(
    case when d.result_type = 'time' then least(p_pb, p_sb) <= e.entry_standard else greatest(p_pb, p_sb) >= e.entry_standard end, false)
  from public.competition_events e join public.event_definitions d on d.code = e.event_code where e.id = p_event;
$$;
revoke all on function private.meets_standard(uuid, integer, integer) from public;

-- Scratched entries give their place back.
create function private.event_full(p_event uuid)
returns boolean
language sql
volatile security definer
set search_path = ''
as $$
  select e.max_entries is not null
    and (select count(*) from public.entries n where n.competition_event_id = e.id and n.status = 'entered') >= e.max_entries
  from public.competition_events e where e.id = p_event;
$$;
revoke all on function private.event_full(uuid) from public;

-- Athletes cannot read entries, so this tells the Register page which events have no place left.
create function public.full_events(p_competition uuid)
returns setof uuid
language sql
stable security definer
set search_path = ''
as $$
  select e.id from public.competition_events e
  where e.competition_id = p_competition and e.max_entries is not null and not e.hidden
    and private.can_view_competition(p_competition) and private.event_full(e.id);
$$;
revoke all on function public.full_events(uuid) from public, anon;
grant execute on function public.full_events(uuid) to authenticated;

create or replace function private.guard_registration_visible()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev record;
begin
  -- The lock makes requests for the last place wait for each other.
  select e.hidden, e.entries_open into ev from public.competition_events e where e.id = new.competition_event_id for no key update;
  if ev.hidden then
    raise exception 'event_hidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.competitions c where c.id = new.competition_id and not c.registration_open) then
    raise exception 'registration_closed' using errcode = '23514';
  end if;
  if not ev.entries_open then
    raise exception 'event_closed' using errcode = '23514';
  end if;
  if private.event_full(new.competition_event_id) then
    raise exception 'event_full' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Accepting, from decide_registration() with its checks moved out: used by a manager, or by the meet itself (p_by null).
create function private.accept_registration(p_id uuid, p_by uuid)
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
  full_before boolean;
begin
  select reg.* into r from public.registrations reg where reg.id = p_id for update;
  perform 1 from public.competition_events e where e.id = r.competition_event_id for no key update;
  full_before := private.event_full(r.competition_event_id);
  select c.organization_id into org from public.competitions c where c.id = r.competition_id;
  if r.team_name is not null then
    if full_before then raise exception 'event_full' using errcode = '23514'; end if;
    begin
      insert into public.entries (competition_id, competition_event_id, team_name, created_by)
        values (r.competition_id, r.competition_event_id, r.team_name, p_by)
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
      values (r.competition_id, r.competition_event_id, athlete, p_by)
      on conflict (competition_event_id, athlete_id) do nothing
      returning id into entry;
    if entry is null then
      -- Already entered by the organizer: takes no new place.
      select e.id into entry from public.entries e where e.competition_event_id = r.competition_event_id and e.athlete_id = athlete;
    elsif full_before then
      raise exception 'event_full' using errcode = '23514';
    end if;
    -- What the organizer typed stays.
    update public.entries e
      set initial_pb = coalesce(e.initial_pb, r.pb), initial_sb = coalesce(e.initial_sb, r.sb), entry_mark = coalesce(e.entry_mark, r.seed_mark)
      where e.id = entry and (r.pb is not null or r.sb is not null or r.seed_mark is not null);
    if r.meet_team_id is not null then
      insert into public.team_members (competition_id, team_id, athlete_id)
        values (r.competition_id, r.meet_team_id, athlete)
        on conflict (competition_id, athlete_id) do nothing;
    end if;
  end if;

  update public.registrations
    set status = 'accepted', note = null, entry_id = entry, decided_by = p_by
    where id = p_id;
end;
$$;
revoke all on function private.accept_registration(uuid, uuid) from public;

create or replace function public.decide_registration(p_id uuid, p_accept boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  select reg.* into r from public.registrations reg where reg.id = p_id for update;
  if not found or not private.can_manage_competition(r.competition_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'already_decided' using errcode = '23514';
  end if;
  if p_accept then
    perform private.accept_registration(p_id, (select auth.uid()));
  else
    update public.registrations
      set status = 'declined', note = nullif(btrim(p_note), ''), decided_by = (select auth.uid())
      where id = p_id;
  end if;
end;
$$;

-- When the meet accepts by itself: accepts the request if it meets the standard. One that cannot be accepted waits
-- for the organizer, like before.
create function private.auto_accept(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.registrations r join public.competitions c on c.id = r.competition_id
    where r.id = p_id and r.status = 'pending' and c.accept_automatically and private.meets_standard(r.competition_event_id, r.pb, r.sb)
  ) then
    perform private.accept_registration(p_id, null);
  end if;
exception when check_violation or unique_violation then
  null;
end;
$$;
revoke all on function private.auto_accept(uuid) from public;

-- p_marks: {"<event id>": {"pb": 10850, "sb": 10910, "seed": "10.90"}}, every part optional.
drop function public.register_for_events(uuid, uuid[], uuid, uuid);
create function public.register_for_events(p_competition uuid, p_events uuid[], p_athlete uuid default null, p_team uuid default null, p_marks jsonb default null)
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
  req uuid;
  asked uuid[] := '{}';
  problem text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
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

  -- In one order for everybody, so two requests never wait for each other's events.
  for ev in select distinct x from unnest(p_events) x order by x loop
    if not exists (select 1 from public.competition_events e where e.id = ev and e.competition_id = p_competition) then
      raise exception 'event_not_in_competition' using errcode = '23514';
    end if;
    problem := private.entry_problem(ev, p.sex, p.date_of_birth);
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
    insert into public.registrations (competition_id, competition_event_id, user_id, managed_athlete_id, meet_team_id, pb, sb, seed_mark)
      values (p_competition, ev, me, p_athlete, p_team,
        (p_marks -> ev::text ->> 'pb')::integer, (p_marks -> ev::text ->> 'sb')::integer, p_marks -> ev::text ->> 'seed')
      on conflict on constraint registrations_unique do nothing
      returning id into req;
    if found then asked := asked || req; end if;
  end loop;
  if p_team is not null then
    update public.registrations r set meet_team_id = p_team
      where r.competition_id = p_competition and r.user_id = me and r.team_name is null and r.status = 'pending'
        and r.managed_athlete_id is not distinct from p_athlete;
  end if;
  foreach req in array asked loop
    perform private.auto_accept(req);
  end loop;
  return cardinality(asked);
end;
$$;
revoke all on function public.register_for_events(uuid, uuid[], uuid, uuid, jsonb) from public, anon;
grant execute on function public.register_for_events(uuid, uuid[], uuid, uuid, jsonb) to authenticated;

-- p_marks: {"<athlete id>": what register_for_events takes}.
drop function public.register_squad(uuid, uuid[], uuid[], uuid, uuid);
create function public.register_squad(p_competition uuid, p_athletes uuid[], p_events uuid[], p_women_team uuid default null, p_men_team uuid default null, p_marks jsonb default null)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  a record;
  team uuid;
  added integer := 0;
begin
  if coalesce(cardinality(p_events), 0) = 0 or cardinality(p_events) > 2000 then
    raise exception 'choose_events' using errcode = '23514';
  end if;
  -- Every event first, in one order, for the same reason as in register_for_events().
  perform private.lock_events(p_competition, p_events);
  for a in
    select x.athlete, array_agg(distinct x.event) as events, (select m.sex from public.managed_athletes m where m.id = x.athlete) as sex
    from unnest(p_athletes, p_events) as x(athlete, event)
    group by x.athlete
  loop
    -- An empty athlete would mean the account holder to register_for_events().
    if a.athlete is null then raise exception 'athlete_not_yours' using errcode = '42501'; end if;
    team := coalesce(
      case a.sex when 'female' then p_women_team when 'male' then p_men_team end,
      (select r.meet_team_id from public.registrations r
        where r.competition_id = p_competition and r.user_id = (select auth.uid()) and r.managed_athlete_id = a.athlete
          and r.status <> 'declined' and r.meet_team_id is not null
        order by r.created_at desc limit 1));
    added := added + public.register_for_events(p_competition, a.events, a.athlete, team, p_marks -> a.athlete::text);
  end loop;
  return added;
end;
$$;
revoke all on function public.register_squad(uuid, uuid[], uuid[], uuid, uuid, jsonb) from public, anon;
grant execute on function public.register_squad(uuid, uuid[], uuid[], uuid, uuid, jsonb) to authenticated;

create function private.lock_events(p_competition uuid, p_events uuid[])
returns void
language sql
volatile security definer
set search_path = ''
as $$
  select 1 from public.competition_events e
  where e.competition_id = p_competition and e.id = any (p_events) and private.can_view_competition(p_competition)
  order by e.id for no key update;
$$;
revoke all on function private.lock_events(uuid, uuid[]) from public;
grant execute on function private.lock_events(uuid, uuid[]) to authenticated;

-- Relay teams follow the same switch; a meet's template carries the settings over.
do $do$
declare
  def text := pg_get_functiondef('public.register_relay_team(uuid, uuid, text, uuid[], uuid)'::regprocedure);
  spot text := 'returning registrations.id into req;';
begin
  if position(spot in def) = 0 then raise exception 'register_relay_team is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  perform private.auto_accept(req);');

  def := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot := 'set scoring_points = f.scoring_points,';
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  def := replace(def, spot, spot || '
      ask_pb = f.ask_pb, ask_sb = f.ask_sb, ask_seed = f.ask_seed, accept_automatically = f.accept_automatically,');
  spot := 'where n.id = v.new_id and o.implement_g is not null;';
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  update public.competition_events n set max_entries = o.max_entries, entry_standard = o.entry_standard
    from _ev v join public.competition_events o on o.id = v.old_id where n.id = v.new_id and (o.max_entries is not null or o.entry_standard is not null);');
end;
$do$;
