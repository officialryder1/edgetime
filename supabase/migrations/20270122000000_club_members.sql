-- Club members (owner, 2026-12-24): a verified club, school or university sees the athletes who name it as their club
-- and accepts or declines each one. Nobody is asked twice: an athlete with no row in club_members is waiting.
--   club_directory.organization_id   the club's own account. Set only when EdgeTime verifies the organization, by its name
--                                    at that moment, and cleared when verification is removed. An organization can rename
--                                    itself at any time, so a rename must never move it to another club's athletes.
--   club_members                     what the club decided (accepted, declined) or that the athlete left. Read and written
--                                    only through the functions below.
-- Clubs see name, sex, year of birth and country. Never phone, email or full date of birth: many athletes are minors.

alter table public.club_directory add column organization_id uuid references public.organizations (id) on delete set null;
create index club_directory_organization_idx on public.club_directory (organization_id);
grant select (organization_id) on public.club_directory to authenticated;

create table public.club_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references public.athlete_profiles (user_id) on delete cascade,
  managed_athlete_id uuid references public.managed_athletes (id) on delete cascade,
  status text not null check (status in ('accepted', 'declined', 'left')),
  decided_by uuid default auth.uid() references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now(),
  check (num_nonnulls(user_id, managed_athlete_id) = 1),
  unique (organization_id, user_id),
  unique (organization_id, managed_athlete_id)
);
create index club_members_user_idx on public.club_members (user_id);
create index club_members_managed_idx on public.club_members (managed_athlete_id);
create index club_members_decided_by_idx on public.club_members (decided_by);
alter table public.club_members enable row level security;
revoke all on public.club_members from anon, authenticated;
create trigger club_members_audit after insert or update or delete on public.club_members
  for each row execute function private.audit_row();

create or replace function private.list_organization_club()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.verified_at is not null and new.kind in ('club', 'school', 'university') and char_length(btrim(new.name)) between 2 and 80
     and private.club_key(new.name) <> '' then
    perform private.directory_club(new.name);
    if tg_op = 'INSERT' or old.verified_at is null then
      update public.club_directory d set organization_id = new.id
        where d.key = private.club_key(new.name) and d.organization_id is null;
    end if;
  elsif new.verified_at is null then
    update public.club_directory d set organization_id = null where d.organization_id = new.id;
  end if;
  return null;
end;
$$;

-- Organizations verified before today, first verified first.
update public.club_directory d set organization_id = (
  select o.id from public.organizations o
  where o.verified_at is not null and o.kind in ('club', 'school', 'university') and private.club_key(o.name) = d.key
  order by o.verified_at limit 1);

-- Everyone who names one of this organization's clubs and has not left. value is account:<id> or managed:<id>.
create function private.club_athletes(p_org uuid)
returns table (value text, user_id uuid, managed_athlete_id uuid, first_name text, last_name text, sex public.athlete_sex,
               birth_year integer, country_code text, status text)
language sql stable security definer set search_path = ''
as $$
  select x.v, x.u, x.m, x.first, x.last, x.s, extract(year from x.born)::integer, x.country, coalesce(c.status, 'waiting')
  from (
    select 'account:' || p.user_id as v, p.user_id as u, null::uuid as m, p.first_name as first, p.last_name as last, p.sex as s,
           p.date_of_birth as born, p.country_code as country, p.directory_id as club from public.athlete_profiles p
    union all
    select 'managed:' || a.id, null, a.id, a.first_name, a.last_name, a.sex, a.date_of_birth, a.country_code, a.directory_id
      from public.managed_athletes a
  ) x
  join public.club_directory d on d.id = x.club and d.organization_id = p_org
  left join public.club_members c on c.organization_id = p_org and (c.user_id = x.u or c.managed_athlete_id = x.m)
  where c.status is distinct from 'left'
$$;
revoke all on function private.club_athletes(uuid) from public;

create function private.can_run_club(p_org uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (private.has_org_role(p_org, array['org_admin']::public.app_role[]) or private.is_platform_admin())
    and exists (select 1 from public.organizations o where o.id = p_org and o.verified_at is not null)
$$;
revoke all on function private.can_run_club(uuid) from public;

-- shortcut: the API returns 1000 rows at most, add pages when a club has more athletes than that.
create function public.club_people(p_org uuid)
returns table (value text, first_name text, last_name text, sex public.athlete_sex, birth_year integer, country_code text, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_run_club(p_org) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query select a.value, a.first_name, a.last_name, a.sex, a.birth_year, a.country_code, a.status
    from private.club_athletes(p_org) a order by lower(a.last_name), lower(a.first_name);
end;
$$;

-- The clubs the signed-in person runs, with how many athletes wait for an answer.
create function public.my_club_accounts()
returns table (organization_id uuid, waiting integer)
language sql stable security definer set search_path = ''
as $$
  select o.id, (select count(*)::integer from private.club_athletes(o.id) a where a.status = 'waiting')
  from public.organizations o
  where private.has_org_role(o.id, array['org_admin']::public.app_role[]) and private.can_run_club(o.id)
    and exists (select 1 from public.club_directory d where d.organization_id = o.id)
$$;

create function public.decide_club_people(p_org uuid, p_people text[], p_accept boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare added integer; changed integer;
begin
  if not private.can_run_club(p_org) then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.club_members (organization_id, user_id, managed_athlete_id, status)
    select p_org, a.user_id, a.managed_athlete_id, case when p_accept then 'accepted' else 'declined' end
    from private.club_athletes(p_org) a where a.value = any(p_people)
  on conflict do nothing;
  get diagnostics added = row_count;
  -- Two unique keys, so an earlier decision is changed on its own.
  update public.club_members c set status = case when p_accept then 'accepted' else 'declined' end,
      decided_by = auth.uid(), decided_at = now()
    from private.club_athletes(p_org) a
    where c.organization_id = p_org and (c.user_id = a.user_id or c.managed_athlete_id = a.managed_athlete_id)
      and a.value = any(p_people) and c.status <> case when p_accept then 'accepted' else 'declined' end;
  get diagnostics changed = row_count;
  return added + changed;
end;
$$;

-- For the signed-in athlete (managed_athlete_id null) and each athlete on their list: where they stand with their club.
-- Only clubs with their own account are listed; the others cannot answer.
create function public.my_clubs()
returns table (managed_athlete_id uuid, club text, status text)
language sql stable security definer set search_path = ''
as $$
  select x.m, d.name, coalesce(c.status, 'waiting')
  from (
    select p.user_id as u, null::uuid as m, p.directory_id as club from public.athlete_profiles p where p.user_id = (select auth.uid())
    union all
    select null, a.id, a.directory_id from public.managed_athletes a where a.manager_id = (select auth.uid())
  ) x
  join public.club_directory d on d.id = x.club and d.organization_id is not null
  left join public.club_members c on c.organization_id = d.organization_id and (c.user_id = x.u or c.managed_athlete_id = x.m)
$$;

-- The athlete, or their coach (p_managed), leaves the club or asks again after leaving. A declined athlete cannot ask again.
create function public.leave_club(p_managed uuid default null, p_leave boolean default true)
returns void language plpgsql security definer set search_path = ''
as $$
declare org uuid; me uuid := auth.uid(); own uuid := case when p_managed is null then me end;
begin
  select d.organization_id into org from public.club_directory d where d.id = case
    when p_managed is null then (select p.directory_id from public.athlete_profiles p where p.user_id = me)
    else (select a.directory_id from public.managed_athletes a where a.id = p_managed and a.manager_id = me) end;
  if org is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_leave then
    update public.club_members c set status = 'left', decided_by = me, decided_at = now()
      where c.organization_id = org and (c.user_id = own or c.managed_athlete_id = p_managed) and c.status = 'accepted';
    insert into public.club_members (organization_id, user_id, managed_athlete_id, status)
      values (org, own, p_managed, 'left') on conflict do nothing;
  else
    delete from public.club_members c
      where c.organization_id = org and (c.user_id = own or c.managed_athlete_id = p_managed) and c.status = 'left';
  end if;
end;
$$;

revoke all on function public.club_people(uuid), public.my_club_accounts(), public.decide_club_people(uuid, text[], boolean),
  public.my_clubs(), public.leave_club(uuid, boolean) from public, anon;
grant execute on function public.club_people(uuid), public.my_club_accounts(), public.decide_club_people(uuid, text[], boolean),
  public.my_clubs(), public.leave_club(uuid, boolean) to authenticated;
