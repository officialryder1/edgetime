-- Organizer console step 3: clubs, athletes, entries and bib numbers.
-- clubs / athletes: an organization's own registry, reused across its competitions.
--   Athletes carry a date of birth (often of minors), so only the people who run the organization's
--   competitions can see them: platform admins, its org admins and managers of one of its competitions.
--   Nothing here is public; public start lists come with step 4, through a view that leaves out birth dates.
-- entries: an athlete in one competition event. The database checks the athlete belongs to the competition's
--   organization, matches the event's sex and fits its age group (age on 31 December of the competition year).
--   Relay teams come later, so relays cannot take individual entries.
-- bibs: one number per athlete per competition; allocate_bibs() numbers everyone still without one.

create type public.athlete_sex as enum ('female', 'male');
create type public.entry_status as enum ('entered', 'scratched');

------------------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------------------
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  short_name text check (char_length(short_name) between 1 and 12),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clubs_unique_name unique (organization_id, name),
  constraint clubs_org_id unique (organization_id, id)
);

create table public.athletes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  sex public.athlete_sex not null,
  date_of_birth date check (date_of_birth >= date '1900-01-01'),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  club_id uuid,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A club from another organization cannot be chosen; removing a club leaves its athletes clubless.
  constraint athletes_club_same_org foreign key (organization_id, club_id)
    references public.clubs (organization_id, id) on delete set null (club_id)
);

-- Lets entries prove their event belongs to the same competition.
alter table public.competition_events add constraint competition_events_comp_id unique (competition_id, id);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  competition_event_id uuid not null,
  athlete_id uuid not null references public.athletes (id) on delete restrict,
  entry_mark text check (entry_mark ~ '^[0-9]{1,5}(:[0-9]{2}){0,2}(\.[0-9]{1,2})?$'),
  status public.entry_status not null default 'entered',
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint entries_unique unique (competition_event_id, athlete_id),
  constraint entries_event_same_competition foreign key (competition_id, competition_event_id)
    references public.competition_events (competition_id, id) on delete cascade
);

create table public.bibs (
  competition_id uuid not null references public.competitions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  number integer not null check (number between 1 and 99999),
  created_at timestamptz not null default now(),
  primary key (competition_id, athlete_id),
  constraint bibs_unique_number unique (competition_id, number)
);

create index athletes_org_name_idx on public.athletes (organization_id, last_name, first_name);
create index athletes_org_club_idx on public.athletes (organization_id, club_id);
create index athletes_created_by_idx on public.athletes (created_by);
create index entries_competition_event_idx on public.entries (competition_id, competition_event_id);
create index entries_athlete_idx on public.entries (athlete_id);
create index entries_created_by_idx on public.entries (created_by);
create index bibs_athlete_idx on public.bibs (athlete_id);

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
-- Who may see and change an organization's clubs and athletes.
create function private.can_manage_org_athletes(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin()
    or private.has_org_role(org, array['org_admin']::public.app_role[])
    or exists (
      select 1 from public.role_assignments r
      join public.competitions c on c.id = r.competition_id
      where r.user_id = (select auth.uid()) and r.role = 'competition_manager' and c.organization_id = org
    );
$$;

revoke all on function private.can_manage_org_athletes(uuid) from public;
grant execute on function private.can_manage_org_athletes(uuid) to authenticated;

-- Age as athletics counts it: years reached by 31 December of the competition year.
create function private.age_on_31_december(dob date, competition_year integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select competition_year - extract(year from dob)::integer;
$$;

-- Eligibility of an entry, checked on every insert and on a change of athlete or event.
create function private.guard_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  ev record;
  age integer;
begin
  select ath.organization_id, ath.sex, ath.date_of_birth into a from public.athletes ath where ath.id = new.athlete_id;

  if a.organization_id is distinct from (select c.organization_id from public.competitions c where c.id = new.competition_id) then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;

  select e.sex, d.category, g.min_age, g.max_age, e.age_group_id
    into ev
    from public.competition_events e
    join public.event_definitions d on d.code = e.event_code
    left join public.age_groups g on g.id = e.age_group_id
    where e.id = new.competition_event_id;

  if ev.category = 'relay' then
    raise exception 'relays_need_teams' using errcode = '23514';
  end if;
  if (ev.sex = 'women' and a.sex <> 'female') or (ev.sex = 'men' and a.sex <> 'male') then
    raise exception 'wrong_sex_for_event' using errcode = '23514';
  end if;

  if ev.age_group_id is not null and (ev.min_age is not null or ev.max_age is not null) then
    if a.date_of_birth is null then
      raise exception 'date_of_birth_required' using errcode = '23514';
    end if;
    select private.age_on_31_december(
      a.date_of_birth,
      extract(year from (c.starts_at at time zone c.timezone))::integer
    ) into age from public.competitions c where c.id = new.competition_id;
    if (ev.min_age is not null and age < ev.min_age) or (ev.max_age is not null and age > ev.max_age) then
      raise exception 'outside_age_group' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_entry() from public;

create trigger entries_guard
  before insert or update of athlete_id, competition_event_id on public.entries
  for each row execute function private.guard_entry();

-- A bib can only go to an athlete of the competition's organization.
create function private.guard_bib()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.athletes a join public.competitions c on c.organization_id = a.organization_id
    where a.id = new.athlete_id and c.id = new.competition_id
  ) then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_bib() from public;

create trigger bibs_guard
  before insert or update on public.bibs
  for each row execute function private.guard_bib();

create trigger clubs_set_updated_at before update on public.clubs
  for each row execute function private.set_updated_at();
create trigger athletes_set_updated_at before update on public.athletes
  for each row execute function private.set_updated_at();
create trigger entries_set_updated_at before update on public.entries
  for each row execute function private.set_updated_at();

create trigger clubs_audit after insert or update or delete on public.clubs
  for each row execute function private.audit_row();
create trigger athletes_audit after insert or update or delete on public.athletes
  for each row execute function private.audit_row();
create trigger entries_audit after insert or update or delete on public.entries
  for each row execute function private.audit_row();
create trigger bibs_audit after insert or update or delete on public.bibs
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Bib allocation: numbers every entered athlete who has no bib yet, from p_start upwards, skipping numbers
-- already used. Order: by last name, or by club then last name. Runs as the caller, so RLS applies.
------------------------------------------------------------------------------------------
create function public.allocate_bibs(p_competition uuid, p_start integer, p_order text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  added integer;
begin
  if not private.can_manage_competition(p_competition) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_start is null or p_start < 1 or p_start > 99999 then
    raise exception 'bad_start' using errcode = '22023';
  end if;
  if p_order is null or p_order not in ('name', 'club') then
    raise exception 'bad_order' using errcode = '22023';
  end if;

  with todo as (
    select a.id,
      row_number() over (
        order by
          case when p_order = 'club' then cl.id is null end,  -- athletes without a club last
          case when p_order = 'club' then cl.name end,
          a.last_name, a.first_name, a.id
      ) as rn
    from public.athletes a
    left join public.clubs cl on cl.id = a.club_id
    where exists (select 1 from public.entries e where e.competition_id = p_competition and e.athlete_id = a.id)
      and not exists (select 1 from public.bibs b where b.competition_id = p_competition and b.athlete_id = a.id)
  ),
  free as (
    select s as num, row_number() over (order by s) as rn
    from generate_series(p_start, 99999) s
    where not exists (select 1 from public.bibs b where b.competition_id = p_competition and b.number = s)
  )
  insert into public.bibs (competition_id, athlete_id, number)
  select p_competition, t.id, f.num from todo t join free f on f.rn = t.rn;

  get diagnostics added = row_count;
  return added;
end;
$$;

revoke all on function public.allocate_bibs(uuid, integer, text) from public, anon;
grant execute on function public.allocate_bibs(uuid, integer, text) to authenticated;

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.clubs enable row level security;
alter table public.athletes enable row level security;
alter table public.entries enable row level security;
alter table public.bibs enable row level security;

revoke all on public.clubs, public.athletes, public.entries, public.bibs from anon, authenticated;

grant select on public.clubs, public.athletes, public.entries, public.bibs to authenticated;
grant insert (organization_id, name, short_name, country_code) on public.clubs to authenticated;
grant update (name, short_name, country_code) on public.clubs to authenticated;
grant delete on public.clubs to authenticated;
grant insert (organization_id, first_name, last_name, sex, date_of_birth, country_code, club_id) on public.athletes to authenticated;
grant update (first_name, last_name, sex, date_of_birth, country_code, club_id) on public.athletes to authenticated;
grant delete on public.athletes to authenticated;
grant insert (competition_id, competition_event_id, athlete_id, entry_mark, status) on public.entries to authenticated;
grant update (entry_mark, status) on public.entries to authenticated;
grant delete on public.entries to authenticated;
grant insert (competition_id, athlete_id, number) on public.bibs to authenticated;
grant update (number) on public.bibs to authenticated;
grant delete on public.bibs to authenticated;

create policy "clubs: organizers see them"
  on public.clubs for select to authenticated using (private.can_manage_org_athletes(organization_id));
create policy "clubs: organizers add"
  on public.clubs for insert to authenticated with check (private.can_manage_org_athletes(organization_id));
create policy "clubs: organizers edit"
  on public.clubs for update to authenticated
  using (private.can_manage_org_athletes(organization_id)) with check (private.can_manage_org_athletes(organization_id));
create policy "clubs: organizers remove"
  on public.clubs for delete to authenticated using (private.can_manage_org_athletes(organization_id));

create policy "athletes: organizers see them"
  on public.athletes for select to authenticated using (private.can_manage_org_athletes(organization_id));
create policy "athletes: organizers add, as themselves"
  on public.athletes for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_manage_org_athletes(organization_id));
create policy "athletes: organizers edit"
  on public.athletes for update to authenticated
  using (private.can_manage_org_athletes(organization_id)) with check (private.can_manage_org_athletes(organization_id));
create policy "athletes: organizers remove"
  on public.athletes for delete to authenticated using (private.can_manage_org_athletes(organization_id));

create policy "entries: competition managers see them"
  on public.entries for select to authenticated using (private.can_manage_competition(competition_id));
create policy "entries: competition managers add, as themselves"
  on public.entries for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_manage_competition(competition_id));
create policy "entries: competition managers edit"
  on public.entries for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "entries: competition managers remove"
  on public.entries for delete to authenticated using (private.can_manage_competition(competition_id));

create policy "bibs: competition managers see them"
  on public.bibs for select to authenticated using (private.can_manage_competition(competition_id));
create policy "bibs: competition managers add"
  on public.bibs for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "bibs: competition managers edit"
  on public.bibs for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "bibs: competition managers remove"
  on public.bibs for delete to authenticated using (private.can_manage_competition(competition_id));
