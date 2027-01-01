-- Track, jump and throw officials only exist in athletics: someone invited for swimming events is plainly a referee or chief judge.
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
      where e.id = any (i.event_ids) and d.sport = 'track_and_field'
    ) end
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  left join public.competitions c on c.id = i.competition_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;
