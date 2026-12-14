-- Phase 1: profiles, organizations, scoped roles, permission helpers, audit log.
-- Design: docs/ARCHITECTURE.md §5–§7. Every table is deny-by-default (RLS on, explicit grants only).

------------------------------------------------------------------------------------------
-- Private schema: helper functions used by RLS policies. Not exposed through the Data API.
------------------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

------------------------------------------------------------------------------------------
-- Types
------------------------------------------------------------------------------------------
create type public.app_role as enum (
  -- platform scope
  'platform_admin',
  -- organization scope
  'org_admin', 'club_manager', 'school_manager', 'coach',
  -- competition scope (competitions table arrives in Phase 3)
  'competition_manager', 'integration_operator', 'results_official', 'referee'
);

create type public.organization_kind as enum (
  'federation', 'sports_council', 'school', 'university', 'club', 'private_organizer'
);

------------------------------------------------------------------------------------------
-- Generic triggers
------------------------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

------------------------------------------------------------------------------------------
-- Profiles: one per auth user, created automatically on sign-up.
------------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 200),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 200)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

------------------------------------------------------------------------------------------
-- Organizations: federations, councils, schools, universities, clubs, private organizers.
------------------------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  slug text not null unique check (char_length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind public.organization_kind not null,
  country_code char(2) not null default 'NG' check (country_code ~ '^[A-Z]{2}$'),
  region text check (char_length(region) <= 100),
  verified_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

------------------------------------------------------------------------------------------
-- Role assignments, scoped to the platform, an organization or a competition.
------------------------------------------------------------------------------------------
create table public.role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  organization_id uuid references public.organizations (id) on delete cascade,
  competition_id uuid, -- foreign key added with the competitions table (Phase 3)
  granted_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint role_matches_scope check (
    (role = 'platform_admin'
      and organization_id is null and competition_id is null)
    or (role in ('org_admin', 'club_manager', 'school_manager', 'coach')
      and organization_id is not null and competition_id is null)
    or (role in ('competition_manager', 'integration_operator', 'results_official', 'referee')
      and competition_id is not null and organization_id is null)
  ),
  constraint role_assignments_unique unique nulls not distinct (user_id, role, organization_id, competition_id)
);

create index role_assignments_user_idx on public.role_assignments (user_id);
create index role_assignments_org_idx on public.role_assignments (organization_id) where organization_id is not null;
create index role_assignments_competition_idx on public.role_assignments (competition_id) where competition_id is not null;

------------------------------------------------------------------------------------------
-- Permission helpers (SECURITY DEFINER so policies can read role_assignments without
-- recursing through its own RLS). All read only the caller's own rows via auth.uid().
------------------------------------------------------------------------------------------
create function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and role = 'platform_admin'
  );
$$;

create function private.has_org_role(org uuid, roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and organization_id = org and role = any (roles)
  );
$$;

create function private.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and organization_id = org
  );
$$;

-- An org admin may see the profiles of people holding roles in their organization.
create function private.can_view_profile(profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select profile_id = (select auth.uid())
    or private.is_platform_admin()
    or exists (
      select 1
      from public.role_assignments target
      join public.role_assignments mine
        on mine.organization_id = target.organization_id
       and mine.user_id = (select auth.uid())
       and mine.role = 'org_admin'
      where target.user_id = profile_id
    );
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.is_platform_admin(),
  private.has_org_role(uuid, public.app_role[]),
  private.is_org_member(uuid),
  private.can_view_profile(uuid)
to anon, authenticated;

------------------------------------------------------------------------------------------
-- Organization rules: verification is platform-admin only; the creator becomes org_admin.
------------------------------------------------------------------------------------------
create function private.guard_organization_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_platform_admin() then
    if (tg_op = 'INSERT' and new.verified_at is not null)
       or (tg_op = 'UPDATE' and new.verified_at is distinct from old.verified_at) then
      raise exception 'Only a platform admin can verify an organization'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger organizations_guard_verification
  before insert or update on public.organizations
  for each row execute function private.guard_organization_verification();

create function private.grant_creator_org_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.role_assignments (user_id, role, organization_id, granted_by)
    values (new.created_by, 'org_admin', new.id, new.created_by)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger organizations_grant_creator_admin
  after insert on public.organizations
  for each row execute function private.grant_creator_org_admin();

------------------------------------------------------------------------------------------
-- Audit log: append-only, written only by triggers, readable only by platform admins.
------------------------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid default auth.uid(),
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  row_id text,
  old_data jsonb,
  new_data jsonb
);

create index audit_log_table_row_idx on public.audit_log (table_name, row_id);
create index audit_log_occurred_idx on public.audit_log (occurred_at desc);

create function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (action, table_name, row_id, old_data, new_data)
  values (
    tg_op,
    tg_table_schema || '.' || tg_table_name,
    coalesce(
      case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
      null
    ),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

create function private.forbid_audit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;

create trigger audit_log_no_update_delete
  before update or delete on public.audit_log
  for each row execute function private.forbid_audit_change();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function private.forbid_audit_change();

create trigger profiles_audit
  after insert or update or delete on public.profiles
  for each row execute function private.audit_row();
create trigger organizations_audit
  after insert or update or delete on public.organizations
  for each row execute function private.audit_row();
create trigger role_assignments_audit
  after insert or update or delete on public.role_assignments
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Privileges: start from nothing, grant only what each API role needs.
------------------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.role_assignments enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.profiles, public.organizations, public.role_assignments, public.audit_log
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

grant select on public.organizations to anon, authenticated;
grant insert (name, slug, kind, country_code, region) on public.organizations to authenticated;
grant update (name, slug, kind, country_code, region, verified_at) on public.organizations to authenticated;
grant delete on public.organizations to authenticated;

grant select, delete on public.role_assignments to authenticated;
grant insert (user_id, role, organization_id, competition_id) on public.role_assignments to authenticated;

grant select on public.audit_log to authenticated;

------------------------------------------------------------------------------------------
-- Policies
------------------------------------------------------------------------------------------
-- profiles
create policy "profiles: view own, org admins view members, platform admins view all"
  on public.profiles for select to authenticated
  using (private.can_view_profile(id));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations
create policy "organizations: public sees verified, members see their own"
  on public.organizations for select to anon, authenticated
  using (
    verified_at is not null
    or created_by = (select auth.uid()) -- creator sees it at once (insert ... returning)
    or private.is_org_member(id)
    or private.is_platform_admin()
  );

create policy "organizations: signed-in users create, as themselves"
  on public.organizations for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "organizations: org admins and platform admins update"
  on public.organizations for update to authenticated
  using (private.has_org_role(id, array['org_admin']::public.app_role[]) or private.is_platform_admin())
  with check (private.has_org_role(id, array['org_admin']::public.app_role[]) or private.is_platform_admin());

create policy "organizations: platform admins delete"
  on public.organizations for delete to authenticated
  using (private.is_platform_admin());

-- role_assignments
create policy "role_assignments: view own, org admins view their org, platform admins view all"
  on public.role_assignments for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_platform_admin()
    or (organization_id is not null
        and private.has_org_role(organization_id, array['org_admin']::public.app_role[]))
  );

-- Org admins manage organization-scoped roles in their own organization only.
-- Platform-scoped and competition-scoped roles: platform admins only (Phase 3 widens competition roles).
create policy "role_assignments: grant"
  on public.role_assignments for insert to authenticated
  with check (
    private.is_platform_admin()
    or (organization_id is not null
        and private.has_org_role(organization_id, array['org_admin']::public.app_role[]))
  );

create policy "role_assignments: revoke"
  on public.role_assignments for delete to authenticated
  using (
    private.is_platform_admin()
    or (organization_id is not null
        and private.has_org_role(organization_id, array['org_admin']::public.app_role[]))
  );

-- audit_log
create policy "audit_log: platform admins read"
  on public.audit_log for select to authenticated
  using (private.is_platform_admin());
