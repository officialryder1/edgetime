-- People with a role on one meet could not read its organization while that was unverified, so every page of the meet
-- answered "page not found". They may now read the organization of a meet they help run.
create function private.helps_organization(org uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.role_assignments r
    join public.competitions c on c.id = r.competition_id
    where r.user_id = (select auth.uid()) and c.organization_id = org
  );
$$;
revoke all on function private.helps_organization(uuid) from public;
grant execute on function private.helps_organization(uuid) to anon, authenticated;

alter policy "organizations: public sees verified, members see their own" on public.organizations
  using (
    verified_at is not null
    or created_by = (select auth.uid())
    or private.is_org_member(id)
    or private.helps_organization(id)
    or private.is_platform_admin()
  );
