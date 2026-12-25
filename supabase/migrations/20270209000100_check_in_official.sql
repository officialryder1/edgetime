-- A check-in official of one meet sees its pages, as a viewer does, and checks entries in and out. Nothing else.
alter table public.role_assignments drop constraint role_matches_scope;
alter table public.role_assignments add constraint role_matches_scope check (
  (role = 'platform_admin' and organization_id is null and competition_id is null)
  or (role in ('org_admin', 'club_manager', 'school_manager', 'coach') and organization_id is not null and competition_id is null)
  or (role in ('competition_manager', 'integration_operator', 'results_official', 'referee', 'competition_viewer', 'check_in_official')
      and competition_id is not null and organization_id is null)
);

alter table public.invitations drop constraint invitations_role_check;
alter table public.invitations add constraint invitations_role_check check (
  (competition_id is null and role in ('org_admin', 'club_manager', 'school_manager', 'coach'))
  or (competition_id is not null and role in ('competition_manager', 'results_official', 'referee', 'competition_viewer', 'check_in_official'))
);

create or replace function private.is_competition_staff(comp uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select private.can_manage_competition(comp) or exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and competition_id = comp
      and role in ('results_official', 'referee', 'competition_viewer', 'check_in_official')
  );
$$;

create or replace function private.can_grant_competition_role(comp uuid, r public.app_role)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select r in ('competition_manager', 'results_official', 'referee', 'competition_viewer', 'check_in_official') and (
    private.is_platform_admin()
    or exists (
      select 1 from public.competitions c
      where c.id = comp and private.has_org_role(c.organization_id, array['org_admin']::public.app_role[])
    )
    or (r <> 'competition_manager' and exists (
      select 1 from public.role_assignments
      where user_id = (select auth.uid()) and competition_id = comp and role = 'competition_manager'
    ))
  );
$$;

create or replace function public.set_check_in(p_entry uuid, p_in boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  select en.id, en.competition_id, en.status into e from public.entries en where en.id = p_entry;
  if not found or not (
    private.can_manage_competition(e.competition_id) or exists (
      select 1 from public.role_assignments ra
      where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role in ('results_official', 'referee', 'check_in_official')
    )
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_in and e.status = 'scratched' then
    raise exception 'scratched' using errcode = '23514';
  end if;
  update public.entries
    set checked_in_at = case when p_in then coalesce(checked_in_at, now()) end,
        checked_in_by = case when p_in then coalesce(checked_in_by, (select auth.uid())) end
    where id = p_entry;
  return p_in;
end;
$$;
