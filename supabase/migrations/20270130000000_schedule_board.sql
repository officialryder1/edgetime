-- The Schedule page works like Roster's (client's team knows it): the round, its title, and the age groups an event is held
-- for change right in the schedule, and each heat can have a start time of its own.

------------------------------------------------------------------------------------------
-- Rounds: a title of their own ("Invitational 100m"), and the round itself can be changed
------------------------------------------------------------------------------------------
alter table public.event_rounds add column title text check (char_length(title) between 1 and 60);
grant insert (title), update (kind, title) on public.event_rounds to authenticated;

create function private.guard_round_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Every event keeps its final.
  if (old.kind = 'final') <> (new.kind = 'final') then
    raise exception 'final_stays' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_round_kind() from public;
create trigger event_rounds_guard_kind before update of kind on public.event_rounds
  for each row execute function private.guard_round_kind();

------------------------------------------------------------------------------------------
-- Heats: a start time of their own; empty means the round's time
------------------------------------------------------------------------------------------
alter table public.heats add column starts_at timestamptz;
grant update (starts_at) on public.heats to authenticated;

create function private.guard_heat_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Results officials may update heats (for the wind); only the schedule's managers set times.
  if new.starts_at is distinct from old.starts_at and (select auth.uid()) is not null and not private.can_manage_round(new.event_round_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_heat_time() from public;
create trigger heats_guard_time before update of starts_at on public.heats
  for each row execute function private.guard_heat_time();

------------------------------------------------------------------------------------------
-- Age groups of an event, from the schedule
------------------------------------------------------------------------------------------
-- p_groups: every age group the event (same event and gender) should be held for. Each has its own event. New ones copy
-- this event's rounds and rules, without times. If this event's own group is not in the list, the event moves to the first
-- new one with its entries, start lists and results, as long as everyone entered fits. Others not in the list are removed
-- when nobody is in them.
create function public.set_event_age_groups(p_event uuid, p_groups uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev public.competition_events;
  added uuid[];
  g uuid;
  fresh uuid;
begin
  select * into ev from public.competition_events where id = p_event for update;
  if ev.id is null or not private.can_manage_competition(ev.competition_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_groups), 0) = 0 then
    raise exception 'pick_age_group' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_groups) x(id)
             where not exists (select 1 from public.age_groups a where a.id = x.id and a.competition_id = ev.competition_id)) then
    raise exception 'age_group_mismatch' using errcode = '23514';
  end if;

  select coalesce(array_agg(a.id order by a.sort_order, a.id), '{}') into added
  from public.age_groups a
  where a.id = any (p_groups) and not exists (
    select 1 from public.competition_events e
    where e.competition_id = ev.competition_id and e.event_code = ev.event_code and e.sex = ev.sex and e.age_group_id = a.id);

  if (ev.age_group_id is null or ev.age_group_id <> all (p_groups)) and cardinality(added) > 0 then
    update public.competition_events set age_group_id = added[1] where id = ev.id;
    added := added[2:];
    if exists (
      select 1 from public.entries en join public.athletes ath on ath.id = en.athlete_id
      where en.competition_event_id = ev.id and en.status = 'entered'
        and private.entry_problem(ev.id, ath.sex, ath.date_of_birth) is not null
    ) or exists (
      select 1 from public.entries en join public.relay_members m on m.entry_id = en.id join public.athletes ath on ath.id = m.athlete_id
      where en.competition_event_id = ev.id and en.status = 'entered'
        and private.entry_problem(ev.id, ath.sex, ath.date_of_birth, true) is not null
    ) then
      raise exception 'entries_do_not_fit' using errcode = '23514';
    end if;
  end if;

  -- An event from before age groups were needed has none; it only changes when it is the one being edited.
  if exists (
    select 1 from public.competition_events e
    where e.competition_id = ev.competition_id and e.event_code = ev.event_code and e.sex = ev.sex
      and (e.age_group_id <> all (p_groups) or (e.age_group_id is null and e.id = ev.id))
      and (exists (select 1 from public.entries en where en.competition_event_id = e.id)
           or exists (select 1 from public.registrations q where q.competition_event_id = e.id and q.status = 'pending'))
  ) then
    raise exception 'has_entries' using errcode = '23514';
  end if;

  foreach g in array added loop
    insert into public.competition_events (competition_id, event_code, sex, age_group_id, hidden, created_by)
      values (ev.competition_id, ev.event_code, ev.sex, g, ev.hidden, (select auth.uid())) returning id into fresh;
    insert into public.event_rounds (competition_event_id, kind, title, advance_by_place, advance_by_time)
      select fresh, r.kind, r.title, r.advance_by_place, r.advance_by_time from public.event_rounds r where r.competition_event_id = ev.id
    on conflict (competition_event_id, kind) do update set title = excluded.title;
  end loop;

  delete from public.competition_events e
    where e.competition_id = ev.competition_id and e.event_code = ev.event_code and e.sex = ev.sex
      and (e.age_group_id <> all (p_groups) or (e.age_group_id is null and e.id = ev.id));
end;
$$;
revoke all on function public.set_event_age_groups(uuid, uuid[]) from public, anon;
grant execute on function public.set_event_age_groups(uuid, uuid[]) to authenticated;

------------------------------------------------------------------------------------------
-- Copying a meet's setup keeps the rounds' titles
------------------------------------------------------------------------------------------
do $do$
declare def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure); changed text;
begin
  changed := replace(def, '(competition_event_id, kind, starts_at, advance_by_place, advance_by_time)', '(competition_event_id, kind, starts_at, advance_by_place, advance_by_time, title)');
  changed := replace(changed, 'r.advance_by_place, r.advance_by_time', 'r.advance_by_place, r.advance_by_time, r.title');
  changed := replace(changed, 'advance_by_time = excluded.advance_by_time;', 'advance_by_time = excluded.advance_by_time, title = excluded.title;');
  if (length(changed) - length(def)) <> length(', title') + length(', r.title') + length(', title = excluded.title') then
    raise exception 'copy_competition_setup is not the version this migration expects';
  end if;
  execute changed;
end;
$do$;

------------------------------------------------------------------------------------------
-- Public start lists and results: each heat's own time
------------------------------------------------------------------------------------------
drop function public.public_round_heats(uuid);
create function public.public_round_heats(p_round uuid)
returns table (heat_id uuid, heat_number integer, lanes integer, heat_wind numeric, official boolean, corrected boolean, official_at timestamptz, entry_id uuid, "position" integer, bib integer, first_name text, last_name text, club text, country_code text, team_name text, runners text, scratched boolean, status public.result_status, mark integer, wind numeric, tiebreak integer[], sex public.athlete_sex, heat_starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select
    h.id, h.number, h.lanes, h.wind,
    ap.approved_at is not null,
    exists (select 1 from public.heat_approvals old where old.heat_id = h.id and old.revoked_at is not null),
    ap.approved_at,
    a.entry_id, a.position, b.number,
    ath.first_name, ath.last_name, cl.name, ath.country_code,
    en.team_name,
    (select string_agg(private.list_name(m_ath.first_name, m_ath.last_name), ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched',
    cr.status, cr.mark, cr.wind, cr.tiebreak,
    ath.sex,
    h.starts_at
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = ce.competition_id and b.athlete_id = ath.id
  left join public.heat_approvals ap on ap.heat_id = h.id and ap.revoked_at is null
  left join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where r.id = p_round and private.can_view_event(ce.id)
  order by h.number, a.position;
$$;
revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated, service_role;
