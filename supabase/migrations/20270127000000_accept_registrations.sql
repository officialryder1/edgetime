-- Accept many requests to enter at once: exactly the ones the organizer saw (p_ids), oldest first, each through
-- decide_registration(). One that can't be accepted (a team name already taken, someone decided it meanwhile) is
-- left as it is and does not stop the rest. Returns how many were accepted.
create function public.accept_registrations(p_ids uuid[]) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  one uuid;
  accepted integer := 0;
begin
  for one in select r.id from public.registrations r where r.id = any (p_ids) order by r.created_at, r.id loop
    begin
      perform public.decide_registration(one, true);
      accepted := accepted + 1;
    exception when check_violation or unique_violation then
      null;
    end;
  end loop;
  return accepted;
end;
$$;
revoke all on function public.accept_registrations(uuid[]) from public, anon;
grant execute on function public.accept_registrations(uuid[]) to authenticated;
