-- Invitations: an organization admin invites someone by email to an organization role.
-- The invite is delivered as a link the admin shares (WhatsApp, email, SMS). The link carries a
-- 256-bit random token; only its SHA-256 hash is stored, so a database leak exposes no usable links.
-- Accepting requires being signed in with the invited, confirmed email address.

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  role public.app_role not null check (role in ('org_admin', 'club_manager', 'school_manager', 'coach')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  constraint invitations_one_outcome check (accepted_at is null or revoked_at is null)
);

create index invitations_org_idx on public.invitations (organization_id);
create index invitations_invited_by_idx on public.invitations (invited_by);
create index invitations_accepted_by_idx on public.invitations (accepted_by);

create trigger invitations_audit
  after insert or update or delete on public.invitations
  for each row execute function private.audit_row();

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;

-- Admins see, create and cancel invitations; accepting goes through accept_invitation() only.
grant select on public.invitations to authenticated;
grant insert (organization_id, email, role, token_hash) on public.invitations to authenticated;
grant update (revoked_at) on public.invitations to authenticated;

create policy "invitations: org admins and platform admins view"
  on public.invitations for select to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.app_role[]) or private.is_platform_admin());

create policy "invitations: org admins and platform admins create, as themselves"
  on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and (private.has_org_role(organization_id, array['org_admin']::public.app_role[]) or private.is_platform_admin())
  );

create policy "invitations: org admins and platform admins cancel open invitations"
  on public.invitations for update to authenticated
  using (
    accepted_at is null and revoked_at is null
    and (private.has_org_role(organization_id, array['org_admin']::public.app_role[]) or private.is_platform_admin())
  )
  with check (revoked_at is not null);

------------------------------------------------------------------------------------------
-- What the invite page may show before someone accepts. The token is the secret, so this is
-- callable without signing in; an unknown token returns no row.
------------------------------------------------------------------------------------------
create function public.invitation_preview(p_token text)
returns table (
  organization_name text,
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
    i.role,
    nullif(p.full_name, ''),
    -- "c•••@example.com": enough to recognise your address, not enough to harvest it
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
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

------------------------------------------------------------------------------------------
-- Accept: checks everything, grants the role, marks the invitation used. Returns the org id.
-- Errors carry a short key in the message for the app to explain:
--   not_signed_in, not_found, accepted, revoked, expired, email_unconfirmed, wrong_email
------------------------------------------------------------------------------------------
create function public.accept_invitation(p_token text)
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

  insert into public.role_assignments (user_id, role, organization_id, granted_by)
  values (me, inv.role, inv.organization_id, inv.invited_by)
  on conflict do nothing;

  update public.invitations set accepted_at = now(), accepted_by = me where id = inv.id;

  return inv.organization_id;
end;
$$;

revoke all on function public.invitation_preview(text), public.accept_invitation(text) from public;
grant execute on function public.invitation_preview(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
