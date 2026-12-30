-- New roles of the officials (client, 30 Dec 2026). A meet manager only looks. A meet is timed by hand or electronically
-- (a round's own choice wins); in electronically timed races only the organizers change or approve results, officials see them.
-- Referees may be for kinds of event too: track, or field (jump and throw).
alter table public.competitions add column timing text not null default 'hand' check (timing in ('hand', 'fat'));
grant select (timing), update (timing) on public.competitions to authenticated;

alter table public.role_assignments drop constraint event_groups_for_officials, add constraint event_groups_for_officials check (event_groups is null
  or (role in ('results_official', 'referee') and event_groups <@ array['track', 'jump', 'throw'] and cardinality(event_groups) between 1 and 3));
alter table public.invitations drop constraint event_groups_for_officials, add constraint event_groups_for_officials check (event_groups is null
  or (role in ('results_official', 'referee') and event_groups <@ array['track', 'jump', 'throw'] and cardinality(event_groups) between 1 and 3));

-- The camera's races only: a jump or throw inside a decathlon is measured by people.
create function private.timed_electronically(round uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.event_rounds r
    join public.competition_events e on e.id = r.competition_event_id
    join public.competitions c on c.id = e.competition_id
    join public.event_definitions d on d.code = coalesce(r.part_code, e.event_code)
    where r.id = round and d.result_type = 'time' and coalesce(r.timing, c.timing) = 'fat'
  );
$$;
revoke all on function private.timed_electronically(uuid) from public, anon, authenticated;

create or replace function private.can_enter_results(round uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.can_manage_round(round) or (not private.timed_electronically(round) and exists (
    select 1 from public.event_rounds r
    where r.id = round and private.has_event_role(r.competition_event_id, array['results_official', 'referee']::public.app_role[])
  ));
$$;

create or replace function private.can_approve_results(round uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.can_manage_round(round) or (not private.timed_electronically(round) and exists (
    select 1 from public.event_rounds r
    where r.id = round and private.has_event_role(r.competition_event_id, array['referee']::public.app_role[])
  ));
$$;

-- From here on: the meet manager leaves everything that changes a meet, and joins everything that shows it.
create or replace function private.can_manage_competition(comp uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_platform_admin()
    or exists (
      select 1 from public.competitions c
      where c.id = comp
        and private.has_org_role(c.organization_id, array['org_admin']::public.app_role[])
    );
$$;

create or replace function private.managed_competitions() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select c.id from public.competitions c
  where (select private.is_platform_admin())
    or c.organization_id in (select r.organization_id from public.role_assignments r where r.user_id = (select auth.uid()) and r.role = 'org_admin');
$$;

create or replace function private.can_grant_competition_role(comp uuid, r public.app_role) returns boolean
language sql stable security definer set search_path to '' as $$
  select r in ('competition_manager', 'results_official', 'referee', 'competition_viewer', 'check_in_official') and private.can_manage_competition(comp);
$$;

create or replace function private.can_manage_org_athletes(org uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_platform_admin() or private.has_org_role(org, array['org_admin']::public.app_role[]);
$$;

create or replace function private.athlete_organizations() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select o.id from public.organizations o
  where (select private.is_platform_admin())
    or o.id in (select r.organization_id from public.role_assignments r where r.user_id = (select auth.uid()) and r.role = 'org_admin');
$$;

create or replace function private.is_competition_staff(comp uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.can_manage_competition(comp) or exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and competition_id = comp
      and role in ('competition_manager', 'results_official', 'referee', 'competition_viewer', 'check_in_official')
  );
$$;

create or replace function private.staff_competitions() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select private.managed_competitions()
  union
  select r.competition_id from public.role_assignments r
  where r.user_id = (select auth.uid()) and r.competition_id is not null
    and r.role in ('competition_manager', 'results_official', 'referee', 'competition_viewer', 'check_in_official');
$$;

-- Who sees attempts and extras; seeing does not depend on the timing.
create or replace function private.result_rounds() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select r.id from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
  where e.competition_id in (select private.managed_competitions())
    or e.competition_id in (select a.competition_id from public.role_assignments a where a.user_id = (select auth.uid()) and a.role = 'competition_manager')
    or (e.competition_id in (select a.competition_id from public.role_assignments a
          where a.user_id = (select auth.uid()) and a.role in ('results_official', 'referee'))
        and private.has_event_role(e.id, array['results_official', 'referee']::public.app_role[]));
$$;

-- The invitation page also says which kind of referee.
create or replace function public.invitation_preview(p_token text)
returns table (organization_name text, competition_id uuid, competition_name text, role public.app_role, invited_by_name text, email_hint text, status text, expires_at timestamptz, event_kinds text[])
language sql stable security definer set search_path to '' as $$
  select
    o.name,
    c.id,
    c.name,
    i.role,
    nullif(p.full_name, ''),
    left(i.email, 1) || '•••' || substring(i.email from position('@' in i.email)),
    case
      when i.accepted_at is not null then 'accepted'
      when i.revoked_at is not null then 'revoked'
      when i.expires_at < now() then 'expired'
      else 'open'
    end,
    i.expires_at,
    case when i.role in ('results_official', 'referee') then i.event_groups || (
      select array_agg(distinct case when d.category in ('jump', 'throw') then d.category::text else 'track' end)
      from public.competition_events e join public.event_definitions d on d.code = e.event_code
      where e.id = any (i.event_ids)
    ) end
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  left join public.competitions c on c.id = i.competition_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;
