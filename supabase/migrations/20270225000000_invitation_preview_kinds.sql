-- The invitation page says "track official": the kinds of event an invited event official is for. Null for every other invitation.
drop function public.invitation_preview(text);
create function public.invitation_preview(p_token text)
returns table (organization_name text, competition_id uuid, competition_name text, role public.app_role, invited_by_name text, email_hint text, status text, expires_at timestamptz, event_kinds text[])
language sql
stable security definer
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
    i.expires_at,
    case when i.role = 'results_official' then i.event_groups || (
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
revoke all on function public.invitation_preview(text) from public;
grant execute on function public.invitation_preview(text) to anon, authenticated, service_role;
