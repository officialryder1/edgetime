-- Athlete registration: athletes ask to enter events of a published competition; the organizer accepts or declines.
-- competitions.entries_close_at: when registration closes (empty: when the competition starts).
-- registrations: one request per athlete account per event. Athletes create them only through
--   register_for_events(), which checks the deadline and that each event fits them; they may withdraw a pending one.
-- decide_registration(): a competition manager accepts (the athlete joins the organization's registry, linked by
--   athletes.user_id, and gets an ordinary entry) or declines with an optional note. Pending requests never reach
--   entries, so start lists, bibs and results are unchanged.
-- Once a request is pending or accepted, the athlete's name, sex and date of birth are locked.

create type public.registration_status as enum ('pending', 'accepted', 'declined');

alter table public.competitions add column entries_close_at timestamptz;
grant insert (entries_close_at), update (entries_close_at) on public.competitions to authenticated;

alter table public.athletes add column user_id uuid references auth.users (id) on delete set null;
alter table public.athletes add constraint athletes_one_per_account unique (organization_id, user_id);
create index athletes_user_idx on public.athletes (user_id);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  competition_event_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.registration_status not null default 'pending',
  note text check (char_length(note) between 1 and 200),
  entry_id uuid references public.entries (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registrations_unique unique (competition_event_id, user_id),
  constraint registrations_event_same_competition foreign key (competition_id, competition_event_id)
    references public.competition_events (competition_id, id) on delete cascade
);

create index registrations_competition_idx on public.registrations (competition_id, status);
create index registrations_user_idx on public.registrations (user_id);
create index registrations_entry_idx on public.registrations (entry_id);
create index registrations_decided_by_idx on public.registrations (decided_by);

create trigger registrations_set_updated_at
  before update on public.registrations
  for each row execute function private.set_updated_at();

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
-- Why an athlete of this sex and birth date cannot enter the event, or null when they can.
create function private.entry_problem(p_event uuid, p_sex public.athlete_sex, p_dob date)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ev record;
  age integer;
begin
  select e.sex, d.category, g.min_age, g.max_age, e.age_group_id,
         extract(year from (c.starts_at at time zone c.timezone))::integer as year
    into ev
    from public.competition_events e
    join public.event_definitions d on d.code = e.event_code
    join public.competitions c on c.id = e.competition_id
    left join public.age_groups g on g.id = e.age_group_id
    where e.id = p_event;

  if ev.category = 'relay' then return 'relays_need_teams'; end if;
  if (ev.sex = 'women' and p_sex <> 'female') or (ev.sex = 'men' and p_sex <> 'male') then
    return 'wrong_sex_for_event';
  end if;
  if ev.age_group_id is not null and (ev.min_age is not null or ev.max_age is not null) then
    if p_dob is null then return 'date_of_birth_required'; end if;
    age := private.age_on_31_december(p_dob, ev.year);
    if (ev.min_age is not null and age < ev.min_age) or (ev.max_age is not null and age > ev.max_age) then
      return 'outside_age_group';
    end if;
  end if;
  return null;
end;
$$;

revoke all on function private.entry_problem(uuid, public.athlete_sex, date) from public;

-- Entries keep their checks; the eligibility part now lives in entry_problem(), shared with registration.
create or replace function private.guard_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  problem text;
begin
  select ath.organization_id, ath.sex, ath.date_of_birth into a from public.athletes ath where ath.id = new.athlete_id;
  if a.organization_id is distinct from (select c.organization_id from public.competitions c where c.id = new.competition_id) then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;
  problem := private.entry_problem(new.competition_event_id, a.sex, a.date_of_birth);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return new;
end;
$$;

-- The signed-in athlete asks to enter events. Returns how many new requests were made.
create function public.register_for_events(p_competition uuid, p_events uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p record;
  c record;
  ev uuid;
  problem text;
  added integer := 0;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select ap.sex, ap.date_of_birth into p from public.athlete_profiles ap where ap.user_id = me;
  if not found then raise exception 'profile_required' using errcode = '23514'; end if;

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

  foreach ev in array p_events loop
    if not exists (select 1 from public.competition_events e where e.id = ev and e.competition_id = p_competition) then
      raise exception 'event_not_in_competition' using errcode = '23514';
    end if;
    problem := private.entry_problem(ev, p.sex, p.date_of_birth);
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
    insert into public.registrations (competition_id, competition_event_id, user_id)
      values (p_competition, ev, me)
      on conflict (competition_event_id, user_id) do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end;
$$;

revoke all on function public.register_for_events(uuid, uuid[]) from public, anon;
grant execute on function public.register_for_events(uuid, uuid[]) to authenticated;

-- A competition manager accepts or declines a pending request.
create function public.decide_registration(p_id uuid, p_accept boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  org uuid;
  ap record;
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
  select a.id into athlete from public.athletes a where a.organization_id = org and a.user_id = r.user_id;
  if athlete is null then
    select * into ap from public.athlete_profiles where user_id = r.user_id;
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id, user_id, created_by)
      values (
        org, btrim(ap.first_name), btrim(ap.last_name), ap.sex, ap.date_of_birth,
        (select cl.id from public.clubs cl where cl.organization_id = org and lower(cl.name) = lower(btrim(ap.club)) limit 1),
        r.user_id, (select auth.uid())
      )
      returning id into athlete;
  end if;

  insert into public.entries (competition_id, competition_event_id, athlete_id, created_by)
    values (r.competition_id, r.competition_event_id, athlete, (select auth.uid()))
    on conflict (competition_event_id, athlete_id) do nothing
    returning id into entry;
  if entry is null then
    select e.id into entry from public.entries e where e.competition_event_id = r.competition_event_id and e.athlete_id = athlete;
  end if;

  update public.registrations
    set status = 'accepted', note = null, entry_id = entry, decided_by = (select auth.uid())
    where id = p_id;
end;
$$;

revoke all on function public.decide_registration(uuid, boolean, text) from public, anon;
grant execute on function public.decide_registration(uuid, boolean, text) to authenticated;

-- Name, sex and date of birth stay as entered once the athlete has a pending or accepted request.
create function private.lock_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.first_name, new.last_name, new.sex, new.date_of_birth) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth)
     and exists (select 1 from public.registrations r where r.user_id = old.user_id and r.status in ('pending', 'accepted')) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.lock_athlete_details() from public;

create trigger athlete_profiles_lock_details
  before update on public.athlete_profiles
  for each row execute function private.lock_athlete_details();

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.registrations enable row level security;

revoke all on public.registrations from anon, authenticated;
grant select, delete on public.registrations to authenticated;

create policy "registrations: athletes see their own, managers those of their competitions"
  on public.registrations for select to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_competition(competition_id));
create policy "registrations: athletes withdraw their own pending ones"
  on public.registrations for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'pending');

-- Organizers see the details of athletes who asked to enter one of their competitions (they decide on age groups).
create policy "athlete_profiles: organizers see those who asked to enter their competitions"
  on public.athlete_profiles for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.user_id = athlete_profiles.user_id and private.can_manage_competition(r.competition_id)
  ));
