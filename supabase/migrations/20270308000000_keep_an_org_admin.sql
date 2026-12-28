-- An organization keeps at least one admin, also when two admins remove each other, or both leave, at the same moment.
-- Removals in one organization go one at a time. Platform admins and the database's own work are free to remove the last;
-- when the organization itself is deleted, it is already gone here and its roles go with it.
create function private.keep_an_org_admin() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if (select auth.uid()) is null or private.is_platform_admin() then
    return old;
  end if;
  perform 1 from public.organizations where id = old.organization_id for no key update;
  if found and not exists (
    select 1 from public.role_assignments r
    where r.organization_id = old.organization_id and r.role = 'org_admin' and r.id <> old.id
  ) then
    raise exception 'last_admin' using errcode = '23514';
  end if;
  return old;
end;
$$;
revoke all on function private.keep_an_org_admin() from public;

create trigger role_assignments_keep_admin before delete on public.role_assignments
  for each row when (old.role = 'org_admin') execute function private.keep_an_org_admin();
