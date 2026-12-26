-- Event officials by kind: track, jump or throw. event_groups gives every event of those kinds, also ones added later;
-- event_ids gives single events; with both, either is enough. Both null still means every event of the meet.
alter table public.role_assignments
  add column event_groups text[],
  add constraint event_groups_for_officials check (event_groups is null or (role = 'results_official' and event_groups <@ array['track', 'jump', 'throw'] and cardinality(event_groups) between 1 and 3));
alter table public.invitations
  add column event_groups text[],
  add constraint event_groups_for_officials check (event_groups is null or (role = 'results_official' and event_groups <@ array['track', 'jump', 'throw'] and cardinality(event_groups) between 1 and 3));
grant insert (event_groups) on public.invitations to authenticated;

-- Mirrors officialGroup in lib/competition-roles.ts. Combined events (the decathlon) go with track.
create or replace function private.has_event_role(ev uuid, roles public.app_role[])
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.competition_events e
    join public.event_definitions d on d.code = e.event_code
    join public.role_assignments ra on ra.competition_id = e.competition_id
    where e.id = ev and ra.user_id = (select auth.uid()) and ra.role = any (roles)
      and ((ra.event_ids is null and ra.event_groups is null)
        or e.id = any (ra.event_ids)
        or case when d.category in ('jump', 'throw') then d.category::text else 'track' end = any (ra.event_groups))
  );
$$;

-- As before, with kinds.
drop function public.set_role_events(uuid, uuid[]);
create function public.set_role_events(p_role uuid, p_events uuid[], p_groups text[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.role_assignments set event_ids = p_events, event_groups = p_groups
    where id = p_role and competition_id is not null and role in ('referee', 'results_official')
      and private.can_grant_competition_role(competition_id, role);
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.set_role_events(uuid, uuid[], text[]) from public, anon;
grant execute on function public.set_role_events(uuid, uuid[], text[]) to authenticated;

-- As before (20270222000000); a second invitation to the same role adds its events and kinds to the ones they have.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invitations;
  me uuid := auth.uid();
  my_email text;
  my_confirmed timestamptz;
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  select * into inv
  from public.invitations
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  for update;

  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if inv.accepted_at is not null then raise exception 'accepted' using errcode = '22023'; end if;
  if inv.revoked_at is not null then raise exception 'revoked' using errcode = '22023'; end if;
  if inv.expires_at < now() then raise exception 'expired' using errcode = '22023'; end if;

  select email, email_confirmed_at into my_email, my_confirmed from auth.users where id = me;
  if my_confirmed is null then raise exception 'email_unconfirmed' using errcode = '42501'; end if;
  if lower(my_email) <> lower(inv.email) then raise exception 'wrong_email' using errcode = '42501'; end if;

  if inv.competition_id is null then
    insert into public.role_assignments (user_id, role, organization_id, granted_by)
    values (me, inv.role, inv.organization_id, inv.invited_by)
    on conflict do nothing;
  else
    insert into public.role_assignments as ra (user_id, role, competition_id, granted_by, event_ids, event_groups)
    values (me, inv.role, inv.competition_id, inv.invited_by, inv.event_ids, inv.event_groups)
    on conflict on constraint role_assignments_unique do update set (event_ids, event_groups) = (
      -- Either one for every event: every event. The aggregates are null for an empty list.
      select
        case when limited then (select array_agg(distinct x) from unnest(ra.event_ids || excluded.event_ids) x) end,
        case when limited then (select array_agg(distinct x) from unnest(ra.event_groups || excluded.event_groups) x) end
      from (select (ra.event_ids is not null or ra.event_groups is not null) and (excluded.event_ids is not null or excluded.event_groups is not null) as limited) l
    );
  end if;

  update public.invitations set accepted_at = now(), accepted_by = me where id = inv.id;

  return coalesce(inv.competition_id, inv.organization_id);
end;
$$;
