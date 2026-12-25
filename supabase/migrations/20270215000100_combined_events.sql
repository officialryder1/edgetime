-- Decathlon and heptathlon: each event inside is a round of its own (kind 'part'), with its own time, start list,
-- results and approval. The overall points are never typed or stored: they are added up from those results.

-- Which events, in which order, and World Athletics' scoring constants (Scoring Tables for Combined Events):
-- points = floor(a * (b - T)^c) for races (seconds), floor(a * (M - b)^c) for jumps (centimetres) and throws (metres).
create table private.combined_parts (
  event_code text not null references public.event_definitions (code),
  sex public.event_sex not null,
  part smallint not null,
  part_code text not null references public.event_definitions (code),
  a numeric not null,
  b numeric not null,
  c numeric not null,
  primary key (event_code, sex, part)
);
create index combined_parts_part_code_idx on private.combined_parts (part_code);
alter table private.combined_parts enable row level security;
insert into private.combined_parts values
  ('Dec', 'men', 1, '100m', 25.4347, 18, 1.81),
  ('Dec', 'men', 2, 'LJ', 0.14354, 220, 1.4),
  ('Dec', 'men', 3, 'SP', 51.39, 1.5, 1.05),
  ('Dec', 'men', 4, 'HJ', 0.8465, 75, 1.42),
  ('Dec', 'men', 5, '400m', 1.53775, 82, 1.81),
  ('Dec', 'men', 6, '110mH', 5.74352, 28.5, 1.92),
  ('Dec', 'men', 7, 'DT', 12.91, 4, 1.1),
  ('Dec', 'men', 8, 'PV', 0.2797, 100, 1.35),
  ('Dec', 'men', 9, 'JT', 10.14, 7, 1.08),
  ('Dec', 'men', 10, '1500m', 0.03768, 480, 1.85),
  ('Hep', 'women', 1, '100mH', 9.23076, 26.7, 1.835),
  ('Hep', 'women', 2, 'HJ', 1.84523, 75, 1.348),
  ('Hep', 'women', 3, 'SP', 56.0211, 1.5, 1.05),
  ('Hep', 'women', 4, '200m', 4.99087, 42.5, 1.81),
  ('Hep', 'women', 5, 'LJ', 0.188807, 210, 1.41),
  ('Hep', 'women', 6, 'JT', 15.9803, 3.8, 1.04),
  ('Hep', 'women', 7, '800m', 0.11193, 254, 1.88);

alter table public.event_rounds
  add column part smallint,
  add column part_code text references public.event_definitions (code),
  add constraint event_rounds_part_check check (
    (kind = 'part') = (part is not null) and (part is null) = (part_code is null) and (part is null or part between 1 and 10)
  ),
  drop constraint event_rounds_unique,
  add constraint event_rounds_unique unique nulls not distinct (competition_event_id, kind, part),
  drop constraint event_rounds_finals_do_not_advance,
  add constraint event_rounds_finals_do_not_advance check (
    kind not in ('final', 'final_b', 'part') or (advance_by_place is null and advance_by_time is null)
  );
create index event_rounds_part_code_idx on public.event_rounds (part_code) where part_code is not null;
-- Read only: the database adds the events inside, so nobody is granted writing these two.
grant select (part, part_code) on public.event_rounds to anon, authenticated;

create or replace function private.add_default_final()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_rounds (competition_event_id, kind) values (new.id, 'final');
  insert into public.event_rounds (competition_event_id, kind, part, part_code)
    select new.id, 'part', p.part, p.part_code from private.combined_parts p where p.event_code = new.event_code and p.sex = new.sex;
  return new;
end;
$$;

-- Events made before this, unless their final already has a start list: those keep their typed totals.
insert into public.event_rounds (competition_event_id, kind, part, part_code)
  select e.id, 'part', p.part, p.part_code
  from public.competition_events e
  join private.combined_parts p on p.event_code = e.event_code and p.sex = e.sex
  where not exists (
    select 1 from public.event_rounds r join public.heats h on h.event_round_id = r.id where r.competition_event_id = e.id
  );

-- One result in points. Hand times count as the electronic time they stand for: 0.24 s more up to 200m, 0.14 s for 400m.
create function private.combined_points(p_event text, p_sex public.event_sex, p_part smallint, p_mark integer, p_hand boolean)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when x.over > 0 then floor(p.a * power(x.over, p.c))::integer else 0 end
  from private.combined_parts p
  join public.event_definitions d on d.code = p.part_code
  cross join lateral (
    select case
      when d.result_type = 'time' and p_hand then
        p.b - ceil(p_mark / 100.0) / 10 - case when d.distance_m <= 200 then 0.24 when d.distance_m = 400 then 0.14 else 0 end
      when d.result_type = 'time' then p.b - ceil(p_mark / 10.0) / 100
      when d.category = 'jump' then p_mark - p.b
      else p_mark / 100.0 - p.b
    end as over
  ) x
  where p.event_code = p_event and p.sex = p_sex and p.part = p_part;
$$;

-- Everyone in a combined event times its events: their result and points in each, and where they stand overall.
-- No mark, a DNF or a DQ in one event is 0 points there. Not starting one, or missing one that is finished, ends it (Rule 39).
create function private.combined_results(p_event uuid)
returns table (
  entry_id uuid, part smallint, status public.result_status, mark integer, wind numeric, points integer, part_official boolean,
  total integer, overall public.result_status, official boolean
)
language sql
stable
set search_path = ''
as $$
  with parts as (
    select r.id, r.part, r.timing, ce.event_code, ce.sex, d.category,
      exists (select 1 from public.heats h where h.event_round_id = r.id)
      and not exists (
        select 1 from public.heats h where h.event_round_id = r.id
          and not exists (select 1 from public.heat_approvals ap where ap.heat_id = h.id and ap.revoked_at is null)
      ) as part_official
    from public.event_rounds r
    join public.competition_events ce on ce.id = r.competition_event_id
    join public.event_definitions d on d.code = r.part_code
    where r.competition_event_id = p_event and r.kind = 'part'
  ),
  marks as (
    select a.entry_id, p.part, cr.status, cr.mark, case when p.category = 'jump' then cr.wind else h.wind end as wind,
      case when cr.status = 'ok' then private.combined_points(p.event_code, p.sex, p.part, cr.mark, p.timing is not distinct from 'hand')
           when cr.status is not null then 0 end as points
    from parts p
    join public.heats h on h.event_round_id = p.id
    join public.heat_assignments a on a.heat_id = h.id
    left join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  ),
  grid as (
    select who.entry_id, p.part, m.status, m.mark, m.wind, m.points, p.part_official, en.status = 'scratched' as scratched
    from (select distinct marks.entry_id from marks) who
    join public.entries en on en.id = who.entry_id
    cross join parts p
    left join marks m on m.entry_id = who.entry_id and m.part = p.part
  )
  select g.entry_id, g.part, g.status, g.mark, g.wind, g.points, g.part_official,
    coalesce(sum(g.points) over w, 0)::integer,
    (case
      when bool_or(g.status is not null and g.status = 'dns' and g.part = 1) over w then 'dns'
      when g.scratched or bool_or(g.status is not null and g.status = 'dns') over w or bool_or(g.part_official and g.status is null) over w then 'dnf'
      when count(g.status) over w > 0 then 'ok'
    end)::public.result_status,
    bool_and(g.part_official) over ()
  from grid g
  window w as (partition by g.entry_id);
$$;
revoke all on function private.combined_points(text, public.event_sex, smallint, integer, boolean) from public;
revoke all on function private.combined_results(uuid) from public;

-- The overall table for whoever may see the event, names included: the public page has no other way to them.
create function public.combined_results(p_event uuid)
returns table (
  entry_id uuid, bib integer, first_name text, last_name text, sex public.athlete_sex, country_code text, club text, scratched boolean,
  part smallint, status public.result_status, mark integer, wind numeric, points integer, part_official boolean,
  total integer, overall public.result_status, official boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.entry_id, b.number, ath.first_name, ath.last_name, ath.sex, ath.country_code, cl.name, en.status = 'scratched',
    t.part, t.status, t.mark, t.wind, t.points, t.part_official, t.total, t.overall, t.official
  from public.competition_events ce
  cross join lateral private.combined_results(ce.id) t
  join public.entries en on en.id = t.entry_id
  join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = ce.competition_id and b.athlete_id = ath.id
  where ce.id = p_event and private.can_view_event(ce.id)
  order by t.entry_id, t.part;
$$;
revoke all on function public.combined_results(uuid) from public;
grant execute on function public.combined_results(uuid) to anon, authenticated;

-- The final of a combined event has no heats: it has started once one of its events has, and is official when all are.
create or replace function public.public_round_progress(p_competition uuid)
returns table (event_round_id uuid, heats integer, started integer, official integer)
language sql
stable
security definer
set search_path = ''
as $$
  with progress as (
    select r.id, r.kind, ce.id as event_id,
      count(h.id)::integer as heats,
      count(h.id) filter (where exists (select 1 from public.current_results rr where rr.heat_id = h.id))::integer as started,
      count(h.id) filter (where exists (
        select 1 from public.heat_approvals ap where ap.heat_id = h.id and ap.revoked_at is null
      ))::integer as official
    from public.competition_events ce
    join public.event_rounds r on r.competition_event_id = ce.id
    left join public.heats h on h.event_round_id = r.id
    where ce.competition_id = p_competition and private.can_view_event(ce.id)
    group by r.id, ce.id
  )
  select p.id,
    case when p.kind = 'final' and i.parts > 0 then case when i.started > 0 then i.parts else 0 end else p.heats end,
    case when p.kind = 'final' and i.parts > 0 then i.started else p.started end,
    case when p.kind = 'final' and i.parts > 0 then i.official else p.official end
  from progress p
  cross join lateral (
    select count(*)::integer as parts,
      count(*) filter (where x.started > 0)::integer as started,
      count(*) filter (where x.heats > 0 and x.official = x.heats)::integer as official
    from progress x where x.event_id = p.event_id and x.kind = 'part'
  ) i;
$$;
