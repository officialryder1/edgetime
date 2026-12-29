-- An account can be signed in on three devices at once (client, 2026-12-29: one login may be shared with extra help).
-- A fourth sign-in signs out the device that has been quiet the longest, so nobody is ever locked out of their account.
create function private.keep_three_sign_ins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.sessions
  where id in (
    select s.id from auth.sessions s
    where s.user_id = new.user_id and s.id <> new.id
    order by greatest(s.created_at, s.refreshed_at at time zone 'utc') desc nulls last, s.id
    offset 2
  );
  return null;
end;
$$;
revoke all on function private.keep_three_sign_ins() from public, anon, authenticated;

create trigger keep_three_sign_ins
  after insert on auth.sessions
  for each row execute function private.keep_three_sign_ins();
