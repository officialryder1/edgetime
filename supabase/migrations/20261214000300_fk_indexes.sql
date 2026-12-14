-- Cover foreign keys flagged by the Supabase performance advisor (used when a profile is deleted:
-- `on delete set null` would otherwise scan these tables).
create index if not exists organizations_created_by_idx on public.organizations (created_by);
create index if not exists role_assignments_granted_by_idx on public.role_assignments (granted_by);
