-- Competitions: the first piece of the organizer console.
-- A competition belongs to one organization. Organization members see all of their organization's
-- competitions (drafts included); everyone else sees only published ones from verified organizations.
-- Org admins (and platform admins) create, edit and delete; competition-scoped roles come later and
-- are already allowed to edit through private.can_manage_competition().
-- Publishing needs a verified organization: enforced by a trigger, not only by the app.

create type public.competition_profile as enum ('track_and_field', 'road_race');
create type public.competition_level as enum ('school', 'club', 'state', 'national', 'international');
create type public.competition_status as enum ('draft', 'published', 'cancelled');

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 3 and 200),
  slug text not null unique check (char_length(slug) <= 100 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  profile public.competition_profile not null,
  level public.competition_level not null,
  status public.competition_status not null default 'draft',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Africa/Lagos' check (char_length(timezone) between 3 and 64),
  venue_name text check (char_length(venue_name) <= 200),
  city text check (char_length(city) <= 100),
  region text check (char_length(region) <= 100),
  country_code text not null default 'NG' check (country_code ~ '^[A-Z]{2}$'),
  about text check (char_length(about) <= 5000),
  contact_email text check (char_length(contact_email) <= 254 and contact_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  contact_phone text check (char_length(contact_phone) <= 30 and contact_phone ~ '^\+?[0-9 ()-]{6,30}$'),
  published_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competitions_dates_in_order check (ends_at >= starts_at)
);

create index competitions_org_idx on public.competitions (organization_id, starts_at desc);
create index competitions_created_by_idx on public.competitions (created_by);
create index competitions_public_idx on public.competitions (starts_at) where status = 'published';

-- Competition-scoped roles (competition_manager, results_official, ...) now point at a real row.
alter table public.role_assignments
  add constraint role_assignments_competition_id_fkey
  foreign key (competition_id) references public.competitions (id) on delete cascade;
create index if not exists role_assignments_competition_fk_idx on public.role_assignments (competition_id);

------------------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------------------
create function private.can_manage_competition(comp uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin()
    or exists (
      select 1 from public.competitions c
      where c.id = comp
        and private.has_org_role(c.organization_id, array['org_admin']::public.app_role[])
    )
    or exists (
      select 1 from public.role_assignments r
      where r.user_id = (select auth.uid()) and r.competition_id = comp and r.role = 'competition_manager'
    );
$$;

revoke all on function private.can_manage_competition(uuid) from public;
grant execute on function private.can_manage_competition(uuid) to authenticated;

-- Publishing rules, checked for every write from the API roles.
create function private.guard_competition_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if not exists (
      select 1 from public.organizations o where o.id = new.organization_id and o.verified_at is not null
    ) then
      raise exception 'org_not_verified' using errcode = '42501';
    end if;
    new.published_at := now();
  end if;
  if tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id then
    raise exception 'A competition cannot move to another organization' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger competitions_guard_status
  before insert or update on public.competitions
  for each row execute function private.guard_competition_status();

create trigger competitions_set_updated_at
  before update on public.competitions
  for each row execute function private.set_updated_at();

create trigger competitions_audit
  after insert or update or delete on public.competitions
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.competitions enable row level security;
revoke all on public.competitions from anon, authenticated;

grant select on public.competitions to anon, authenticated;
grant insert (organization_id, name, slug, profile, level, status, starts_at, ends_at, timezone, venue_name, city,
  region, country_code, about, contact_email, contact_phone) on public.competitions to authenticated;
grant update (name, profile, level, status, starts_at, ends_at, timezone, venue_name, city, region, country_code,
  about, contact_email, contact_phone) on public.competitions to authenticated;
grant delete on public.competitions to authenticated;

create policy "competitions: public sees published ones of verified organizations"
  on public.competitions for select to anon, authenticated
  using (
    status in ('published', 'cancelled')
    and published_at is not null
    and exists (select 1 from public.organizations o where o.id = organization_id and o.verified_at is not null)
  );

create policy "competitions: organization members and managers see all of theirs"
  on public.competitions for select to authenticated
  using (private.is_org_member(organization_id) or private.can_manage_competition(id));

create policy "competitions: org admins create, as themselves"
  on public.competitions for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (private.has_org_role(organization_id, array['org_admin']::public.app_role[]) or private.is_platform_admin())
  );

create policy "competitions: managers edit"
  on public.competitions for update to authenticated
  using (private.can_manage_competition(id))
  with check (private.can_manage_competition(id));

create policy "competitions: org admins delete drafts"
  on public.competitions for delete to authenticated
  using (
    status = 'draft'
    and (private.has_org_role(organization_id, array['org_admin']::public.app_role[]) or private.is_platform_admin())
  );
