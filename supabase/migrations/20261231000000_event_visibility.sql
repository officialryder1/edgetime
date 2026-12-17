-- Event visibility: an organizer can hide an event from the public. A hidden event, its rounds, start lists,
-- results, participants and points do not show on the public site; athletes cannot ask to enter it. The meet's
-- staff (managers, officials, viewers) still see and run it as usual.

alter table public.competition_events add column hidden boolean not null default false;
grant update (hidden) on public.competition_events to authenticated;
create policy "competition_events: managers edit"
  on public.competition_events for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));

-- Whether the caller may see this event: shown events go with their competition, hidden ones only to its staff.
create function private.can_view_event(ev uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.can_view_competition(e.competition_id) and (not e.hidden or private.is_competition_staff(e.competition_id))
    from public.competition_events e where e.id = ev
  ), false);
$$;
revoke all on function private.can_view_event(uuid) from public;
grant execute on function private.can_view_event(uuid) to anon, authenticated;
-- The public's read policies call the staff check directly; for anon it is always false.
grant execute on function private.is_competition_staff(uuid) to anon;

drop policy "competition_events: visible with the competition" on public.competition_events;
create policy "competition_events: visible with the competition"
  on public.competition_events for select to anon, authenticated
  using (private.can_view_competition(competition_id) and (not hidden or private.is_competition_staff(competition_id)));

drop policy "event_rounds: visible with the competition" on public.event_rounds;
create policy "event_rounds: visible with the competition"
  on public.event_rounds for select to anon, authenticated
  using (private.can_view_event(competition_event_id));

-- Athletes cannot ask to enter a hidden event (the Register page does not list it either).
create function private.guard_registration_visible()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.competition_events e where e.id = new.competition_event_id and e.hidden) then
    raise exception 'event_hidden' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger registrations_event_visible
  before insert on public.registrations
  for each row execute function private.guard_registration_visible();

------------------------------------------------------------------------------------------
-- Public functions: the same bodies with the event check added.
------------------------------------------------------------------------------------------
create or replace function public.public_round_heats(p_round uuid)
returns table (heat_id uuid, heat_number integer, lanes integer, heat_wind numeric, official boolean, corrected boolean,
  official_at timestamptz, entry_id uuid, "position" integer, bib integer, first_name text, last_name text, club text,
  country_code text, team_name text, runners text, scratched boolean, status public.result_status, mark integer, wind numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.id, h.number, h.lanes, h.wind,
    ap.approved_at is not null,
    exists (select 1 from public.heat_approvals old where old.heat_id = h.id and old.revoked_at is not null),
    ap.approved_at,
    a.entry_id, a.position, b.number,
    ath.first_name, ath.last_name, cl.name, ath.country_code,
    en.team_name,
    (select string_agg(m_ath.first_name || ' ' || m_ath.last_name, ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched',
    cr.status, cr.mark, cr.wind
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

create or replace function public.public_round_progress(p_competition uuid)
returns table (event_round_id uuid, heats integer, started integer, official integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    count(h.id)::integer,
    count(h.id) filter (where exists (select 1 from public.result_revisions rr where rr.heat_id = h.id))::integer,
    count(h.id) filter (where exists (
      select 1 from public.heat_approvals ap where ap.heat_id = h.id and ap.revoked_at is null
    ))::integer
  from public.competition_events ce
  join public.event_rounds r on r.competition_event_id = ce.id
  left join public.heats h on h.event_round_id = r.id
  where ce.competition_id = p_competition and private.can_view_event(ce.id)
  group by r.id;
$$;

create or replace function public.public_competition_participants(p_competition uuid)
returns table (entry_id uuid, competition_event_id uuid, athlete_id uuid, first_name text, last_name text, club text,
  country_code text, bib integer, team_name text, runners text, scratched boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    en.id, en.competition_event_id, ath.id,
    ath.first_name, ath.last_name, cl.name, ath.country_code, b.number,
    en.team_name,
    (select string_agg(m_ath.first_name || ' ' || m_ath.last_name, ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched'
  from public.entries en
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = en.competition_id and b.athlete_id = ath.id
  where en.competition_id = p_competition and private.can_view_event(en.competition_event_id);
$$;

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

-- Standings: a hidden event scores only in the staff's view, never on the public page.
create or replace function public.competition_scoring(p_competition uuid)
returns table (round_id uuid, event_code text, event_name text, sex public.event_sex, age_group text, age_group_order smallint,
  result_type public.result_type, relay boolean, entry_id uuid, athlete_id uuid, first_name text, last_name text,
  country_code text, club text, team_name text, status public.result_status, mark integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, d.code, d.name, ce.sex, g.name, g.sort_order, d.result_type, d.category = 'relay',
    en.id, ath.id, ath.first_name, ath.last_name, ath.country_code,
    case when d.category = 'relay' then (
      select min(c2.name)
      from public.relay_members m
      join public.athletes a2 on a2.id = m.athlete_id
      left join public.clubs c2 on c2.id = a2.club_id
      where m.entry_id = en.id and m.leg <= 4
      having count(distinct a2.club_id) = 1 and bool_and(a2.club_id is not null)
    ) else cl.name end,
    en.team_name, cr.status, cr.mark
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.event_definitions d on d.code = ce.event_code
  left join public.age_groups g on g.id = ce.age_group_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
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
