-- The client no longer needs Viewer: a meet manager sees the same pages and changes nothing either.
-- The enum value stays (Postgres cannot drop one) but nobody holds it and nobody can hand it out.
delete from public.role_assignments v
where v.role = 'competition_viewer' and exists (
  select 1 from public.role_assignments m
  where m.user_id = v.user_id and m.competition_id = v.competition_id and m.role = 'competition_manager'
);
update public.role_assignments set role = 'competition_manager' where role = 'competition_viewer';
update public.invitations set role = 'competition_manager' where role = 'competition_viewer' and accepted_at is null;
-- Organization admins may create any invitation, so the table itself refuses it; accepted ones stay as history.
alter table public.invitations add constraint invitations_no_viewer check (role <> 'competition_viewer' or accepted_at is not null);

create or replace function private.can_grant_competition_role(comp uuid, r public.app_role) returns boolean
language sql stable security definer set search_path to '' as $$
  select r in ('competition_manager', 'results_official', 'referee', 'check_in_official') and private.can_manage_competition(comp);
$$;
