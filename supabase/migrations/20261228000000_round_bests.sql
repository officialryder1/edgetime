-- Personal and season bests on start lists and results.
-- round_bests(round): for each athlete on the round's start list, their best mark in the same event before this round
-- (pb) and their best in the same calendar year (sb), from official results on EdgeTime.
-- What counts:
--   * the same person: the same registry athlete, or another organization's registry row of the same athlete account
--     (athletes.user_id) or the same coach-managed athlete (athletes.managed_athlete_id);
--   * the same event code (hurdle heights and implement weights by age group are not told apart yet);
--   * official heats only (an active approval), status ok, of published competitions or of this same competition;
--   * earlier than this round: by round start, or the competition start when a round has no time;
--   * where wind is measured, not wind-aided (over +2.0 m/s); a missing reading counts.
-- Season = calendar year in each competition's own time zone. Relay teams have no bests.
-- Visibility: the caller must be able to view this round's competition (private.can_view_competition); the marks
-- returned come only from results the public can already see, or from this competition.
create function public.round_bests(p_round uuid)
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
    where r.id = p_round and private.can_view_competition(ce.competition_id)
  ),
  people as (
    select distinct a.entry_id, ath.id as athlete_id, ath.user_id, ath.managed_athlete_id
    from here
    join public.heat_assignments a on a.event_round_id = here.round_id
    join public.entries en on en.id = a.entry_id
    join public.athletes ath on ath.id = en.athlete_id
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
  )
  -- shortcut: the OR join scans every past result of the event; add an index or a person key once history grows large.
  select p.entry_id,
    case when here.result_type = 'time' then min(x.mark) else max(x.mark) end,
    case when here.result_type = 'time'
      then min(x.mark) filter (where x.season = here.season)
      else max(x.mark) filter (where x.season = here.season) end
  from here
  cross join people p
  join past x on x.athlete_id = p.athlete_id or x.user_id = p.user_id or x.managed_athlete_id = p.managed_athlete_id
  group by p.entry_id, here.result_type, here.season;
$$;

revoke all on function public.round_bests(uuid) from public;
grant execute on function public.round_bests(uuid) to anon, authenticated;
