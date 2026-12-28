-- Only EdgeTime creates organizations (client, 2026-12-28): whoever wants to host a meet contacts EdgeTime first.
alter policy "organizations: signed-in users create, as themselves" on public.organizations
  with check (created_by = (select auth.uid()) and (select private.is_platform_admin()));
alter policy "organizations: signed-in users create, as themselves" on public.organizations
  rename to "organizations: platform admins create, as themselves";
-- Created by EdgeTime means checked by EdgeTime. guard_organization_verification still refuses it for anyone else.
grant insert (verified_at) on public.organizations to authenticated;
