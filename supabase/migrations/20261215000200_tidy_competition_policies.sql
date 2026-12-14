-- Housekeeping after step 2.
-- 1. competitions had two permissive SELECT policies for `authenticated` (performance advisor 0006).
--    Same visibility, one policy per role. The signed-in rule checks the row's own columns
--    (not private.can_view_competition, which re-reads the table and so cannot see a row that is
--    being inserted: INSERT ... RETURNING would fail).
-- 2. accept_invitation: dev allowed anon to execute it, prod did not. The function already refuses
--    signed-out callers; this makes both projects identical (signed-in only).

drop policy "competitions: public sees published ones of verified organizations" on public.competitions;
drop policy "competitions: organization members and managers see all of theirs" on public.competitions;

create policy "competitions: public sees published ones of verified organizations"
  on public.competitions for select to anon
  using (
    status in ('published', 'cancelled')
    and published_at is not null
    and exists (select 1 from public.organizations o where o.id = organization_id and o.verified_at is not null)
  );

create policy "competitions: signed-in users see public ones and all of their organizations"
  on public.competitions for select to authenticated
  using (
    (status in ('published', 'cancelled')
      and published_at is not null
      and exists (select 1 from public.organizations o where o.id = organization_id and o.verified_at is not null))
    or private.is_org_member(organization_id)
    or private.can_manage_competition(id)
  );

revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;
