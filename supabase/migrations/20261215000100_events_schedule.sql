-- Organizer console step 2: events and schedule.
-- event_definitions: the shared catalogue (seeded here, read-only through the API).
-- age_groups: per competition; ages are counted on 31 December of the competition year (World Athletics rule).
-- competition_events: a catalogue event offered for one sex and one age group (null = open to all ages).
-- event_rounds: heats, semifinals, finals ... with a start time and Q (by place) / q (by time) advancement.
-- Visibility follows the competition; writes need private.can_manage_competition().

create type public.event_category as enum (
  'sprint', 'hurdles', 'middle_distance', 'long_distance', 'steeplechase', 'race_walk', 'relay',
  'road', 'cross_country', 'trail', 'jump', 'throw', 'combined'
);
create type public.result_type as enum ('time', 'distance', 'height', 'points');
create type public.event_sex as enum ('men', 'women', 'mixed');
create type public.round_kind as enum ('heat', 'quarterfinal', 'semifinal', 'qualification', 'final_b', 'final');

------------------------------------------------------------------------------------------
-- Catalogue
------------------------------------------------------------------------------------------
create table public.event_definitions (
  code text primary key check (code ~ '^[A-Za-z0-9]+$' and char_length(code) <= 20),
  name text not null check (char_length(name) between 2 and 60),
  category public.event_category not null,
  result_type public.result_type not null,
  distance_m integer check (distance_m > 0),
  uses_lanes boolean not null default false,
  wind_measured boolean not null default false,
  road_race_profile boolean not null default false,
  sort_order smallint not null
);

insert into public.event_definitions (code, name, category, result_type, distance_m, uses_lanes, wind_measured, road_race_profile, sort_order) values
  ('60m',     '60m',                   'sprint',          'time',      60, true,  false, false,  10),
  ('100m',    '100m',                  'sprint',          'time',     100, true,  true,  false,  20),
  ('200m',    '200m',                  'sprint',          'time',     200, true,  true,  false,  30),
  ('400m',    '400m',                  'sprint',          'time',     400, true,  false, false,  40),
  ('60mH',    '60m hurdles',           'hurdles',         'time',      60, true,  false, false, 110),
  ('80mH',    '80m hurdles',           'hurdles',         'time',      80, true,  true,  false, 115),
  ('100mH',   '100m hurdles',          'hurdles',         'time',     100, true,  true,  false, 120),
  ('110mH',   '110m hurdles',          'hurdles',         'time',     110, true,  true,  false, 130),
  ('300mH',   '300m hurdles',          'hurdles',         'time',     300, true,  false, false, 140),
  ('400mH',   '400m hurdles',          'hurdles',         'time',     400, true,  false, false, 150),
  ('800m',    '800m',                  'middle_distance', 'time',     800, true,  false, false, 210),
  ('1500m',   '1500m',                 'middle_distance', 'time',    1500, false, false, false, 220),
  ('Mile',    'Mile',                  'middle_distance', 'time',    1609, false, false, false, 230),
  ('3000m',   '3000m',                 'middle_distance', 'time',    3000, false, false, false, 240),
  ('5000m',   '5000m',                 'long_distance',   'time',    5000, false, false, false, 310),
  ('10000m',  '10,000m',               'long_distance',   'time',   10000, false, false, false, 320),
  ('2000mSC', '2000m steeplechase',    'steeplechase',    'time',    2000, false, false, false, 410),
  ('3000mSC', '3000m steeplechase',    'steeplechase',    'time',    3000, false, false, false, 420),
  ('5000mW',  '5000m race walk',       'race_walk',       'time',    5000, false, false, false, 510),
  ('10000mW', '10,000m race walk',     'race_walk',       'time',   10000, false, false, false, 520),
  ('10kmW',   '10km race walk (road)', 'race_walk',       'time',   10000, false, false, true,  530),
  ('20kmW',   '20km race walk (road)', 'race_walk',       'time',   20000, false, false, true,  540),
  ('4x100m',  '4 × 100m relay',        'relay',           'time',     400, true,  false, false, 610),
  ('4x200m',  '4 × 200m relay',        'relay',           'time',     800, true,  false, false, 620),
  ('4x400m',  '4 × 400m relay',        'relay',           'time',    1600, true,  false, false, 630),
  ('5km',     '5km road',              'road',            'time',    5000, false, false, true,  710),
  ('10km',    '10km road',             'road',            'time',   10000, false, false, true,  720),
  ('15km',    '15km road',             'road',            'time',   15000, false, false, true,  730),
  ('HM',      'Half marathon',         'road',            'time',   21098, false, false, true,  740),
  ('Mar',     'Marathon',              'road',            'time',   42195, false, false, true,  750),
  ('XC4km',   'Cross country 4km',     'cross_country',   'time',    4000, false, false, true,  810),
  ('XC6km',   'Cross country 6km',     'cross_country',   'time',    6000, false, false, true,  820),
  ('XC8km',   'Cross country 8km',     'cross_country',   'time',    8000, false, false, true,  830),
  ('XC10km',  'Cross country 10km',    'cross_country',   'time',   10000, false, false, true,  840),
  ('Trail',   'Trail race',            'trail',           'time',    null, false, false, true,  910),
  ('HJ',      'High jump',             'jump',            'height',  null, false, false, false, 1010),
  ('PV',      'Pole vault',            'jump',            'height',  null, false, false, false, 1020),
  ('LJ',      'Long jump',             'jump',            'distance',null, false, true,  false, 1030),
  ('TJ',      'Triple jump',           'jump',            'distance',null, false, true,  false, 1040),
  ('SP',      'Shot put',              'throw',           'distance',null, false, false, false, 1110),
  ('DT',      'Discus throw',          'throw',           'distance',null, false, false, false, 1120),
  ('HT',      'Hammer throw',          'throw',           'distance',null, false, false, false, 1130),
  ('JT',      'Javelin throw',         'throw',           'distance',null, false, false, false, 1140),
  ('Pen',     'Pentathlon',            'combined',        'points',  null, false, false, false, 1210),
  ('Hep',     'Heptathlon',            'combined',        'points',  null, false, false, false, 1220),
  ('Dec',     'Decathlon',             'combined',        'points',  null, false, false, false, 1230);

------------------------------------------------------------------------------------------
-- Per-competition tables
------------------------------------------------------------------------------------------
create table public.age_groups (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  min_age smallint check (min_age between 0 and 120),
  max_age smallint check (max_age between 0 and 120),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint age_groups_range check (min_age is null or max_age is null or min_age <= max_age),
  constraint age_groups_unique_name unique (competition_id, name)
);

create table public.competition_events (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  event_code text not null references public.event_definitions (code),
  sex public.event_sex not null,
  age_group_id uuid references public.age_groups (id) on delete restrict,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint competition_events_unique unique nulls not distinct (competition_id, event_code, sex, age_group_id)
);

create table public.event_rounds (
  id uuid primary key default gen_random_uuid(),
  competition_event_id uuid not null references public.competition_events (id) on delete cascade,
  kind public.round_kind not null,
  starts_at timestamptz,
  advance_by_place smallint check (advance_by_place between 1 and 99),
  advance_by_time smallint check (advance_by_time between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_rounds_unique unique (competition_event_id, kind),
  constraint event_rounds_finals_do_not_advance
    check (kind not in ('final', 'final_b') or (advance_by_place is null and advance_by_time is null))
);

create index age_groups_competition_idx on public.age_groups (competition_id, sort_order);
create index competition_events_competition_idx on public.competition_events (competition_id);
create index competition_events_age_group_idx on public.competition_events (age_group_id);
create index competition_events_event_code_idx on public.competition_events (event_code);
create index competition_events_created_by_idx on public.competition_events (created_by);
create index event_rounds_starts_idx on public.event_rounds (competition_event_id, starts_at);

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
-- Who can see a competition (and so its events and schedule): same rule as the competitions policies.
create function private.can_view_competition(comp uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.competitions c
    where c.id = comp
      and (
        (c.status in ('published', 'cancelled') and c.published_at is not null
          and exists (select 1 from public.organizations o where o.id = c.organization_id and o.verified_at is not null))
        or private.is_org_member(c.organization_id)
      )
  ) or private.can_manage_competition(comp);
$$;

revoke all on function private.can_view_competition(uuid) from public;
grant execute on function private.can_view_competition(uuid) to anon, authenticated;

-- An event's age group must belong to the same competition; mixed is only for relays.
create function private.guard_competition_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.age_group_id is not null and not exists (
    select 1 from public.age_groups g where g.id = new.age_group_id and g.competition_id = new.competition_id
  ) then
    raise exception 'age_group_mismatch' using errcode = '23514';
  end if;
  if new.sex = 'mixed' and not exists (
    select 1 from public.event_definitions d where d.code = new.event_code and d.category = 'relay'
  ) then
    raise exception 'mixed_only_relays' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger competition_events_guard
  before insert or update on public.competition_events
  for each row execute function private.guard_competition_event();

-- Every new event gets a final, so it always has at least one round to schedule.
create function private.add_default_final()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_rounds (competition_event_id, kind) values (new.id, 'final');
  return new;
end;
$$;

revoke all on function private.add_default_final() from public;

create trigger competition_events_default_final
  after insert on public.competition_events
  for each row execute function private.add_default_final();

create trigger event_rounds_set_updated_at
  before update on public.event_rounds
  for each row execute function private.set_updated_at();

create trigger age_groups_audit after insert or update or delete on public.age_groups
  for each row execute function private.audit_row();
create trigger competition_events_audit after insert or update or delete on public.competition_events
  for each row execute function private.audit_row();
create trigger event_rounds_audit after insert or update or delete on public.event_rounds
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.event_definitions enable row level security;
alter table public.age_groups enable row level security;
alter table public.competition_events enable row level security;
alter table public.event_rounds enable row level security;

revoke all on public.event_definitions, public.age_groups, public.competition_events, public.event_rounds
  from anon, authenticated;

grant select on public.event_definitions, public.age_groups, public.competition_events, public.event_rounds
  to anon, authenticated;
grant insert (competition_id, name, min_age, max_age, sort_order) on public.age_groups to authenticated;
grant update (name, min_age, max_age, sort_order) on public.age_groups to authenticated;
grant delete on public.age_groups to authenticated;
grant insert (competition_id, event_code, sex, age_group_id) on public.competition_events to authenticated;
grant delete on public.competition_events to authenticated;
grant insert (competition_event_id, kind, starts_at, advance_by_place, advance_by_time) on public.event_rounds to authenticated;
grant update (starts_at, advance_by_place, advance_by_time) on public.event_rounds to authenticated;
grant delete on public.event_rounds to authenticated;

create policy "event_definitions: everyone reads the catalogue"
  on public.event_definitions for select to anon, authenticated using (true);

create policy "age_groups: visible with the competition"
  on public.age_groups for select to anon, authenticated using (private.can_view_competition(competition_id));
create policy "age_groups: managers add"
  on public.age_groups for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "age_groups: managers edit"
  on public.age_groups for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "age_groups: managers remove"
  on public.age_groups for delete to authenticated using (private.can_manage_competition(competition_id));

create policy "competition_events: visible with the competition"
  on public.competition_events for select to anon, authenticated using (private.can_view_competition(competition_id));
create policy "competition_events: managers add, as themselves"
  on public.competition_events for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_manage_competition(competition_id));
create policy "competition_events: managers remove"
  on public.competition_events for delete to authenticated using (private.can_manage_competition(competition_id));

create policy "event_rounds: visible with the competition"
  on public.event_rounds for select to anon, authenticated
  using (exists (
    select 1 from public.competition_events e
    where e.id = competition_event_id and private.can_view_competition(e.competition_id)
  ));
create policy "event_rounds: managers add"
  on public.event_rounds for insert to authenticated
  with check (exists (
    select 1 from public.competition_events e
    where e.id = competition_event_id and private.can_manage_competition(e.competition_id)
  ));
create policy "event_rounds: managers edit"
  on public.event_rounds for update to authenticated
  using (exists (
    select 1 from public.competition_events e
    where e.id = competition_event_id and private.can_manage_competition(e.competition_id)
  ))
  with check (exists (
    select 1 from public.competition_events e
    where e.id = competition_event_id and private.can_manage_competition(e.competition_id)
  ));
create policy "event_rounds: managers remove"
  on public.event_rounds for delete to authenticated
  using (exists (
    select 1 from public.competition_events e
    where e.id = competition_event_id and private.can_manage_competition(e.competition_id)
  ));
