-- The Start lists table, as in Roster: bests typed by the organizer and a note beside each athlete.
-- Bests are in the event's unit, as results are (milliseconds, centimetres or points), and are what the athlete had
-- before this meet. round_bests() takes the better of what was typed and what EdgeTime knows, so start lists, results
-- and the public pages all follow. The note is for the people running the meet: entries are readable by staff only.
alter table public.entries
  add column initial_pb integer check (initial_pb > 0),
  add column initial_sb integer check (initial_sb > 0),
  add column start_note text check (char_length(start_note) between 1 and 100);
grant update (initial_pb, initial_sb, start_note) on public.entries to authenticated;

create or replace function public.round_bests(p_round uuid)
returns table (entry_id uuid, pb integer, sb integer)
language sql
stable
security definer
set search_path = ''
as $$
  with here as (
    select r.id as round_id, ce.competition_id, ce.event_code, d.result_type, d.wind_measured, d.category,
      coalesce(r.starts_at, c.starts_at) as at,
      date_part('year', coalesce(r.starts_at, c.starts_at) at time zone c.timezone) as season
    from public.event_rounds r
    join public.competition_events ce on ce.id = r.competition_event_id
    join public.competitions c on c.id = ce.competition_id
    join public.event_definitions d on d.code = ce.event_code
    where r.id = p_round and private.can_view_event(ce.id)
  ),
  people as (
    select distinct a.entry_id, en.initial_pb, en.initial_sb, ath.id as athlete_id, ath.user_id, ath.managed_athlete_id
    from here
    join public.heat_assignments a on a.event_round_id = here.round_id
    join public.entries en on en.id = a.entry_id
    left join public.athletes ath on ath.id = en.athlete_id
  ),
  past as (
    select ath.id as athlete_id, ath.user_id, ath.managed_athlete_id, cr.mark,
      date_part('year', coalesce(r.starts_at, c.starts_at) at time zone c.timezone) as season
    from here
    join public.competition_events ce on ce.event_code = here.event_code
    join public.competitions c on c.id = ce.competition_id
      and (c.status = 'published' or c.id = here.competition_id)
    join public.event_rounds r on r.competition_event_id = ce.id
    join public.heats h on h.event_round_id = r.id
    join public.heat_approvals ap on ap.heat_id = h.id and ap.revoked_at is null
    join public.current_results cr on cr.heat_id = h.id
    join public.entries en on en.id = cr.entry_id
    join public.athletes ath on ath.id = en.athlete_id
    where coalesce(r.starts_at, c.starts_at) < here.at
      and cr.status = 'ok' and cr.mark is not null
      and (not here.wind_measured
           or coalesce(case when here.category = 'jump' then cr.wind else h.wind end, 0) <= 2.0)
  ),
  -- shortcut: the OR join scans every past result of the event; add an index or a person key once history grows large.
  marks as (
    select p.entry_id, x.mark, x.season = here.season as this_season
    from here
    cross join people p
    join past x on x.athlete_id = p.athlete_id or x.user_id = p.user_id or x.managed_athlete_id = p.managed_athlete_id
    union all select p.entry_id, p.initial_pb, false from people p where p.initial_pb is not null
    union all select p.entry_id, p.initial_sb, true from people p where p.initial_sb is not null
  )
  select m.entry_id,
    case when here.result_type = 'time' then min(m.mark) else max(m.mark) end,
    case when here.result_type = 'time'
      then min(m.mark) filter (where m.this_season)
      else max(m.mark) filter (where m.this_season) end
  from here cross join marks m
  group by m.entry_id, here.result_type;
$$;
