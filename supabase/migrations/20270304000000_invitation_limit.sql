-- Every invitation sends an email, so there is a limit per 24 hours: 50 by one person, 10 to one address.
-- Counted in the audit log, because deleting a draft competition deletes its invitations. The name sorts after
-- invitations_audit on purpose: triggers run by name, so this row (and each row of a bulk insert) is already logged.
create function private.limit_invitations() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  -- One at a time per person and per address, or two at once would both pass.
  perform pg_advisory_xact_lock(hashtextextended('invite-by:' || new.invited_by, 0));
  perform pg_advisory_xact_lock(hashtextextended('invite-to:' || lower(new.email), 0));
  if exists (
    select 1 from public.audit_log l
    where l.occurred_at > now() - interval '24 hours' and l.table_name = 'public.invitations' and l.action = 'INSERT'
    having count(*) filter (where l.new_data ->> 'invited_by' = new.invited_by::text) > 50
      or count(*) filter (where lower(l.new_data ->> 'email') = lower(new.email)) > 10
  ) then
    raise exception 'too_many_invitations' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke all on function private.limit_invitations() from public;

create trigger invitations_limit after insert on public.invitations
  for each row execute function private.limit_invitations();
