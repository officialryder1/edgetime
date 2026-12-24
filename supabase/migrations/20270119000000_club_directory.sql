-- One list of clubs and schools for the whole of EdgeTime (owner, 2026-12-24), so every athlete is tied to one club.
--   club_directory            the shared list. `key` is the name without case, spaces and punctuation, so
--                             "Kings College" and "King's College" are one club. Any signed-in person reads it.
--   managed_athletes, athlete_profiles, clubs .directory_id   set from the typed name by triggers; a new name joins the list.
-- The first two also take the list's spelling. An organizer's own club keeps the name they gave it.
-- registry_athlete(): an athlete who joins an organizer's list brings their club along (it used to be dropped unless the
-- organizer had a club of the same name).

create function private.club_key(p_name text)
returns text language sql immutable set search_path = ''
as $$ select regexp_replace(lower(p_name), '[^[:alnum:]]', '', 'g') $$;

create table public.club_directory (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  key text not null unique generated always as (private.club_key(name)) stored check (key <> ''),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index club_directory_created_by_idx on public.club_directory (created_by);
alter table public.club_directory enable row level security;
revoke all on public.club_directory from anon, authenticated;
grant select (id, name) on public.club_directory to authenticated;
create policy "club_directory: signed-in people see it" on public.club_directory for select to authenticated using (true);

-- The club with this name, added when it is new.
create function private.directory_club(p_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare found_id uuid; wanted text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
begin
  if wanted = '' or wanted is null then return null; end if;
  insert into public.club_directory (name) values (wanted) on conflict (key) do nothing;
  select d.id into found_id from public.club_directory d where d.key = private.club_key(wanted);
  return found_id;
end;
$$;
revoke all on function private.directory_club(text) from public;

alter table public.managed_athletes add column directory_id uuid references public.club_directory (id);
alter table public.athlete_profiles add column directory_id uuid references public.club_directory (id);
alter table public.clubs add column directory_id uuid references public.club_directory (id);
create index managed_athletes_directory_idx on public.managed_athletes (directory_id);
create index athlete_profiles_directory_idx on public.athlete_profiles (directory_id);
create index clubs_directory_idx on public.clubs (directory_id);

create function private.tie_athlete_club()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.directory_id := private.directory_club(new.club);
  new.club := (select d.name from public.club_directory d where d.id = new.directory_id);
  return new;
end;
$$;
create function private.tie_org_club()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.directory_id := private.directory_club(new.name);
  return new;
end;
$$;
-- A verified club, school or university is on the list from the start.
create function private.list_organization_club()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.verified_at is not null and new.kind in ('club', 'school', 'university') and char_length(btrim(new.name)) between 2 and 80
     and private.club_key(new.name) <> '' then
    perform private.directory_club(new.name);
  end if;
  return null;
end;
$$;
revoke all on function private.tie_athlete_club(), private.tie_org_club(), private.list_organization_club() from public;

-- What is there already, oldest spelling first.
do $$
declare n text;
begin
  for n in
    select x.name from (
      select o.name, o.created_at from public.organizations o where o.verified_at is not null and o.kind in ('club', 'school', 'university')
      union all select c.name, c.created_at from public.clubs c
      union all select m.club, m.created_at from public.managed_athletes m
      union all select p.club, p.created_at from public.athlete_profiles p
    ) x where char_length(btrim(x.name)) between 2 and 80 and private.club_key(x.name) <> '' order by x.created_at
  loop
    perform private.directory_club(n);
  end loop;
end $$;
update public.clubs c set directory_id = d.id from public.club_directory d where d.key = private.club_key(c.name);
update public.managed_athletes m set directory_id = d.id, club = d.name from public.club_directory d where d.key = private.club_key(m.club);
update public.athlete_profiles p set directory_id = d.id, club = d.name from public.club_directory d where d.key = private.club_key(p.club);

alter table public.clubs alter column directory_id set not null;
alter table public.clubs add constraint clubs_unique_directory unique (organization_id, directory_id);
create trigger clubs_tie before insert or update of name on public.clubs
  for each row execute function private.tie_org_club();
create trigger managed_athletes_tie_club before insert or update of club on public.managed_athletes
  for each row execute function private.tie_athlete_club();
create trigger athlete_profiles_tie_club before insert or update of club on public.athlete_profiles
  for each row execute function private.tie_athlete_club();
create trigger organizations_list_club after insert or update of name, kind, verified_at on public.organizations
  for each row execute function private.list_organization_club();

create or replace function private.registry_athlete(p_org uuid, p_user uuid, p_managed uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  athlete uuid;
  their_club uuid;
  ap record;
begin
  if p_managed is not null then
    select a.id into athlete from public.athletes a where a.organization_id = p_org and a.managed_athlete_id = p_managed;
    select m.first_name, m.last_name, m.sex, m.date_of_birth, m.directory_id, m.country_code into ap
      from public.managed_athletes m where m.id = p_managed;
  else
    select a.id into athlete from public.athletes a where a.organization_id = p_org and a.user_id = p_user;
    select p.first_name, p.last_name, p.sex, p.date_of_birth, p.directory_id, p.country_code into ap
      from public.athlete_profiles p where p.user_id = p_user;
  end if;

  if ap.directory_id is not null then
    insert into public.clubs (organization_id, name, country_code)
      select p_org, d.name, o.country_code from public.club_directory d, public.organizations o where d.id = ap.directory_id and o.id = p_org
      on conflict do nothing;
    select c.id into their_club from public.clubs c where c.organization_id = p_org and c.directory_id = ap.directory_id;
  end if;

  if athlete is null then
    insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, country_code, club_id,
                                 user_id, managed_athlete_id, created_by)
      values (
        p_org, btrim(ap.first_name), btrim(ap.last_name), ap.sex, ap.date_of_birth, ap.country_code, their_club,
        case when p_managed is null then p_user end, p_managed, (select auth.uid())
      )
      returning id into athlete;
  else
    -- The organizer's own choice of club stays.
    update public.athletes set club_id = their_club where id = athlete and club_id is null and their_club is not null;
  end if;
  return athlete;
end;
$$;

-- Athletes accepted before today whose club was dropped get it back.
insert into public.clubs (organization_id, name, country_code)
  select distinct a.organization_id, d.name, o.country_code
  from public.athletes a
    join public.organizations o on o.id = a.organization_id
    left join public.managed_athletes m on m.id = a.managed_athlete_id
    left join public.athlete_profiles p on p.user_id = a.user_id
    join public.club_directory d on d.id = coalesce(m.directory_id, p.directory_id)
  where a.club_id is null
  on conflict do nothing;
update public.athletes a set club_id = c.id
  from public.clubs c
  where a.club_id is null and c.organization_id = a.organization_id
    and c.directory_id = coalesce(
      (select m.directory_id from public.managed_athletes m where m.id = a.managed_athlete_id),
      (select p.directory_id from public.athlete_profiles p where p.user_id = a.user_id));
