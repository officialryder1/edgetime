-- Coaches enter their athletes, countries for athletes, and competition banners.
-- managed_athletes: athletes a coach, parent or school adds once under their own account (as on Roster and
--   Athletic.net) and then enters into any competition through the same request flow as athletes themselves.
--   registrations.managed_athlete_id says which of them a request is for (null: the account holder).
--   Accepting creates the organizer's registry athlete once per organization (athletes.managed_athlete_id).
-- athlete_profiles.country_code: who the athlete represents (default Nigeria), copied to the registry on accept.
-- competitions.banner_path: a banner in the public storage bucket competition-banners, under the competition's id.

------------------------------------------------------------------------------------------
-- Countries
------------------------------------------------------------------------------------------
alter table public.athlete_profiles
  add column country_code text not null default 'NG' check (country_code ~ '^[A-Z]{2}$');
grant insert (country_code), update (country_code) on public.athlete_profiles to authenticated;

------------------------------------------------------------------------------------------
-- Athletes a coach looks after
------------------------------------------------------------------------------------------
create table public.managed_athletes (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  date_of_birth date not null check (date_of_birth between date '1900-01-01' and current_date),
  sex public.athlete_sex not null,
  club text check (club is null or char_length(btrim(club)) between 1 and 100),
  country_code text not null default 'NG' check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index managed_athletes_manager_idx on public.managed_athletes (manager_id);

create trigger managed_athletes_set_updated_at
  before update on public.managed_athletes
  for each row execute function private.set_updated_at();

alter table public.registrations
  add column managed_athlete_id uuid references public.managed_athletes (id) on delete cascade;
create index registrations_managed_athlete_idx on public.registrations (managed_athlete_id);
alter table public.registrations drop constraint registrations_unique;
alter table public.registrations
  add constraint registrations_unique unique nulls not distinct (competition_event_id, user_id, managed_athlete_id);

alter table public.athletes
  add column managed_athlete_id uuid references public.managed_athletes (id) on delete set null;
alter table public.athletes add constraint athletes_one_per_managed unique (organization_id, managed_athlete_id);
create index athletes_managed_idx on public.athletes (managed_athlete_id);

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
drop function public.register_for_events(uuid, uuid[]);

-- The signed-in account asks to enter events, for itself (p_athlete null) or for one of its athletes.
-- Returns how many new requests were made.
create function public.register_for_events(p_competition uuid, p_events uuid[], p_athlete uuid default null)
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
  -- Everyone on the public site has a profile (it holds the accepted terms), coaches included.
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

  foreach ev in array p_events loop
    if not exists (select 1 from public.competition_events e where e.id = ev and e.competition_id = p_competition) then
      raise exception 'event_not_in_competition' using errcode = '23514';
    end if;
    problem := private.entry_problem(ev, p.sex, p.date_of_birth);
    if problem is not null then
      raise exception '%', problem using errcode = '23514';
    end if;
    insert into public.registrations (competition_id, competition_event_id, user_id, managed_athlete_id)
      values (p_competition, ev, me, p_athlete)
      on conflict on constraint registrations_unique do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end;
$$;

revoke all on function public.register_for_events(uuid, uuid[], uuid) from public, anon;
grant execute on function public.register_for_events(uuid, uuid[], uuid) to authenticated;

-- A competition manager accepts or declines a pending request.
create or replace function public.decide_registration(p_id uuid, p_accept boolean, p_note text default null)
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
  if r.managed_athlete_id is not null then
    select a.id into athlete from public.athletes a where a.organization_id = org and a.managed_athlete_id = r.managed_athlete_id;
    select m.first_name, m.last_name, m.sex, m.date_of_birth, m.club, m.country_code into ap
      from public.managed_athletes m where m.id = r.managed_athlete_id;
  else
    select a.id into athlete from public.athletes a where a.organization_id = org and a.user_id = r.user_id;
    select p.first_name, p.last_name, p.sex, p.date_of_birth, p.club, p.country_code into ap
      from public.athlete_profiles p where p.user_id = r.user_id;
  end if;

  if athlete is null then
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, country_code, club_id,
                                 user_id, managed_athlete_id, created_by)
      values (
        org, btrim(ap.first_name), btrim(ap.last_name), ap.sex, ap.date_of_birth, ap.country_code,
        (select cl.id from public.clubs cl where cl.organization_id = org and lower(cl.name) = lower(btrim(ap.club)) limit 1),
        case when r.managed_athlete_id is null then r.user_id end, r.managed_athlete_id, (select auth.uid())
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

-- A coach's own requests for their athletes do not lock the coach's own details.
create or replace function private.lock_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.first_name, new.last_name, new.sex, new.date_of_birth) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth)
     and exists (select 1 from public.registrations r
                 where r.user_id = old.user_id and r.managed_athlete_id is null and r.status in ('pending', 'accepted')) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- The same lock for a coach's athletes.
create function private.lock_managed_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.first_name, new.last_name, new.sex, new.date_of_birth) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth)
     and exists (select 1 from public.registrations r where r.managed_athlete_id = old.id and r.status in ('pending', 'accepted')) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.lock_managed_athlete_details() from public;

create trigger managed_athletes_lock_details
  before update on public.managed_athletes
  for each row execute function private.lock_managed_athlete_details();

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.managed_athletes enable row level security;

revoke all on public.managed_athletes from anon, authenticated;
grant select, delete on public.managed_athletes to authenticated;
grant insert (first_name, last_name, date_of_birth, sex, club, country_code) on public.managed_athletes to authenticated;
grant update (first_name, last_name, date_of_birth, sex, club, country_code) on public.managed_athletes to authenticated;

-- shortcut: no cap on how many athletes one account adds; add one if accounts abuse it.
create policy "managed_athletes: coaches see their own"
  on public.managed_athletes for select to authenticated
  using (manager_id = (select auth.uid()));
create policy "managed_athletes: coaches add, as themselves"
  on public.managed_athletes for insert to authenticated
  with check (manager_id = (select auth.uid()));
create policy "managed_athletes: coaches edit their own"
  on public.managed_athletes for update to authenticated
  using (manager_id = (select auth.uid()))
  with check (manager_id = (select auth.uid()));
-- Not while a request for them is waiting or accepted: the organizer's records point at them.
create policy "managed_athletes: coaches remove their own without open requests"
  on public.managed_athletes for delete to authenticated
  using (manager_id = (select auth.uid()) and not exists (
    select 1 from public.registrations r where r.managed_athlete_id = managed_athletes.id and r.status in ('pending', 'accepted')
  ));
create policy "managed_athletes: organizers see those entered in their competitions"
  on public.managed_athletes for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.managed_athlete_id = managed_athletes.id and private.can_manage_competition(r.competition_id)
  ));

-- A coach's request shows the organizer the athlete, not the coach's own details.
drop policy "athlete_profiles: organizers see those who asked to enter their competitions" on public.athlete_profiles;
create policy "athlete_profiles: organizers see those who asked to enter their competitions"
  on public.athlete_profiles for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.user_id = athlete_profiles.user_id and r.managed_athlete_id is null
      and private.can_manage_competition(r.competition_id)
  ));

------------------------------------------------------------------------------------------
-- Competition banners
------------------------------------------------------------------------------------------
alter table public.competitions
  add column banner_path text check (banner_path is null or banner_path like id::text || '/%');
grant update (banner_path) on public.competitions to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('competition-banners', 'competition-banners', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

-- Files live under "<competition id>/"; anyone may view them (public bucket), managers of that competition write.
create policy "competition-banners: managers see"
  on storage.objects for select to authenticated
  using (bucket_id = 'competition-banners' and private.can_manage_competition(((storage.foldername(name))[1])::uuid));
create policy "competition-banners: managers upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'competition-banners' and private.can_manage_competition(((storage.foldername(name))[1])::uuid));
create policy "competition-banners: managers remove"
  on storage.objects for delete to authenticated
  using (bucket_id = 'competition-banners' and private.can_manage_competition(((storage.foldername(name))[1])::uuid));
