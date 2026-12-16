-- Per-competition access: give a person rights to one meet, by private invite link.
--   competition_manager  Admin   everything except deleting the meet (already existed)
--   referee              Update  enter and approve results (already existed)
--   results_official     Update  enter results (already existed)
--   competition_viewer   Read    see every console page of the meet, change nothing (new)
-- Org admins grant all four; competition managers grant every level below their own.

------------------------------------------------------------------------------------------
-- Roles
------------------------------------------------------------------------------------------
alter table public.role_assignments drop constraint role_matches_scope;
alter table public.role_assignments add constraint role_matches_scope check (
  (role = 'platform_admin'
    and organization_id is null and competition_id is null)
  or (role in ('org_admin', 'club_manager', 'school_manager', 'coach')
    and organization_id is not null and competition_id is null)
  or (role in ('competition_manager', 'integration_operator', 'results_official', 'referee', 'competition_viewer')
    and competition_id is not null and organization_id is null)
);

-- Anyone with a part in this competition: managers (and org admins, platform admins) plus its officials and viewers.
create function private.is_competition_staff(comp uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_competition(comp) or exists (
    select 1 from public.role_assignments
    where user_id = (select auth.uid()) and competition_id = comp
      and role in ('results_official', 'referee', 'competition_viewer')
  );
$$;

create function private.is_round_staff(round uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.is_competition_staff(e.competition_id)
    from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
    where r.id = round
  ), false);
$$;

-- Who may give (or take away) a competition role: org admins and platform admins any of them,
-- the competition's managers every one except manager.
create function private.can_grant_competition_role(comp uuid, r public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select r in ('competition_manager', 'results_official', 'referee', 'competition_viewer') and (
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

revoke all on function private.is_competition_staff(uuid), private.is_round_staff(uuid),
  private.can_grant_competition_role(uuid, public.app_role) from public;
grant execute on function private.is_competition_staff(uuid), private.is_round_staff(uuid),
  private.can_grant_competition_role(uuid, public.app_role) to authenticated;

-- Staff see a draft competition, its age groups, events and rounds (and their bests).
create or replace function private.can_view_competition(comp uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.competitions c
    where c.id = comp
      and (
        (c.status in ('published', 'cancelled') and c.published_at is not null
          and exists (select 1 from public.organizations o where o.id = c.organization_id and o.verified_at is not null))
        or private.is_org_member(c.organization_id)
      )
  ) or private.is_competition_staff(comp);
$$;

-- Managers see the profiles (names) of the people with a role in their competitions.
create or replace function private.can_view_profile(profile_id uuid)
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
    )
    or exists (
      select 1 from public.role_assignments target
      where target.user_id = profile_id and target.competition_id is not null
        and private.can_manage_competition(target.competition_id)
    );
$$;

------------------------------------------------------------------------------------------
-- Read access for staff (writes keep their existing rules)
------------------------------------------------------------------------------------------
create policy "competitions: competition staff see theirs"
  on public.competitions for select to authenticated using (private.is_competition_staff(id));
create policy "entries: competition staff see them"
  on public.entries for select to authenticated using (private.is_competition_staff(competition_id));
create policy "bibs: competition staff see them"
  on public.bibs for select to authenticated using (private.is_competition_staff(competition_id));
create policy "heats: competition staff see them"
  on public.heats for select to authenticated using (private.is_round_staff(event_round_id));
create policy "heat_assignments: competition staff see them"
  on public.heat_assignments for select to authenticated using (private.is_round_staff(event_round_id));
create policy "result_revisions: competition staff see them"
  on public.result_revisions for select to authenticated using (private.is_round_staff(event_round_id));
create policy "heat_approvals: competition staff see them"
  on public.heat_approvals for select to authenticated using (private.is_round_staff(event_round_id));
create policy "relay_members: competition staff see them"
  on public.relay_members for select to authenticated
  using (exists (select 1 from public.entries e where e.id = entry_id and private.is_competition_staff(e.competition_id)));
-- Athletes and clubs belong to the organization's registry: staff see only those in their competition.
create policy "athletes: competition staff see those entered"
  on public.athletes for select to authenticated
  using (
    exists (select 1 from public.entries e where e.athlete_id = athletes.id and private.is_competition_staff(e.competition_id))
    or exists (
      select 1 from public.relay_members m join public.entries e on e.id = m.entry_id
      where m.athlete_id = athletes.id and private.is_competition_staff(e.competition_id)
    )
  );
create policy "clubs: competition staff see those of entered athletes"
  on public.clubs for select to authenticated
  using (exists (
    select 1 from public.athletes a join public.entries e on e.athlete_id = a.id
    where a.club_id = clubs.id and private.is_competition_staff(e.competition_id)
  ) or exists (
    select 1 from public.athletes a
    join public.relay_members m on m.athlete_id = a.id
    join public.entries e on e.id = m.entry_id
    where a.club_id = clubs.id and private.is_competition_staff(e.competition_id)
  ));

------------------------------------------------------------------------------------------
-- Granting and removing competition roles
------------------------------------------------------------------------------------------
create policy "role_assignments: competition managers see their competition's people"
  on public.role_assignments for select to authenticated
  using (competition_id is not null and private.can_manage_competition(competition_id));
create policy "role_assignments: grant competition roles"
  on public.role_assignments for insert to authenticated
  with check (competition_id is not null and private.can_grant_competition_role(competition_id, role));
create policy "role_assignments: remove competition roles"
  on public.role_assignments for delete to authenticated
  using (competition_id is not null and private.can_grant_competition_role(competition_id, role));

------------------------------------------------------------------------------------------
-- Invitations to one competition
------------------------------------------------------------------------------------------
alter table public.invitations
  add column competition_id uuid references public.competitions (id) on delete cascade;
create index invitations_competition_idx on public.invitations (competition_id) where competition_id is not null;

alter table public.invitations drop constraint invitations_role_check;
alter table public.invitations add constraint invitations_role_check check (
  (competition_id is null and role in ('org_admin', 'club_manager', 'school_manager', 'coach'))
  or (competition_id is not null and role in ('competition_manager', 'results_official', 'referee', 'competition_viewer'))
);

-- A competition invitation always names the competition's own organization.
create function private.set_invitation_organization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.competition_id is not null then
    select organization_id into new.organization_id from public.competitions where id = new.competition_id;
  end if;
  return new;
end;
$$;
create trigger invitations_set_organization
  before insert on public.invitations
  for each row execute function private.set_invitation_organization();

grant insert (competition_id) on public.invitations to authenticated;

create policy "invitations: competition managers view their competition's"
  on public.invitations for select to authenticated
  using (competition_id is not null and private.can_manage_competition(competition_id));
create policy "invitations: competition access granters create, as themselves"
  on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and competition_id is not null
    and private.can_grant_competition_role(competition_id, role)
  );
create policy "invitations: competition access granters cancel open ones"
  on public.invitations for update to authenticated
  using (
    accepted_at is null and revoked_at is null
    and competition_id is not null and private.can_grant_competition_role(competition_id, role)
  )
  with check (revoked_at is not null);

-- The invite page also names the competition.
drop function public.invitation_preview(text);
create function public.invitation_preview(p_token text)
returns table (
  organization_name text,
  competition_id uuid,
  competition_name text,
  role public.app_role,
  invited_by_name text,
  email_hint text,
  status text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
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
    i.expires_at
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  left join public.competitions c on c.id = i.competition_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;
revoke all on function public.invitation_preview(text) from public;
grant execute on function public.invitation_preview(text) to anon, authenticated;

-- Accept: a competition invitation grants its role on the competition. Returns the competition id
-- for those, the organization id otherwise (invitation_preview says which).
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
    insert into public.role_assignments (user_id, role, competition_id, granted_by)
    values (me, inv.role, inv.competition_id, inv.invited_by)
    on conflict do nothing;
  end if;

  update public.invitations set accepted_at = now(), accepted_by = me where id = inv.id;

  return coalesce(inv.competition_id, inv.organization_id);
end;
$$;
revoke all on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;
