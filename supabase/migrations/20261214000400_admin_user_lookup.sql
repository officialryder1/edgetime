-- Platform admins need to find a user by email (to grant a role) and to see the emails of
-- the people shown in role lists and the audit log. Emails live in auth.users, which the
-- Data API cannot read, so these two SECURITY DEFINER functions expose exactly that, and
-- only to platform admins. Everyone else gets an error, so they cannot probe for accounts.

create function public.admin_find_user(p_email text)
returns table (id uuid, full_name text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only a platform admin can look up users' using errcode = '42501';
  end if;
  return query
    select u.id, p.full_name, u.email::text
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(trim(p_email))
    limit 1;
end;
$$;

create function public.admin_user_emails(p_ids uuid[])
returns table (id uuid, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only a platform admin can read user emails' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) > 500 then
    raise exception 'Ask for at most 500 users at a time' using errcode = '22023';
  end if;
  return query
    select u.id, u.email::text from auth.users u where u.id = any (p_ids);
end;
$$;

revoke all on function public.admin_find_user(text), public.admin_user_emails(uuid[]) from public, anon;
grant execute on function public.admin_find_user(text), public.admin_user_emails(uuid[]) to authenticated;
