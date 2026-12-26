-- Client video 2026-12-26: "Take requests" sets every event of the meet, and single events are then picked from there.
-- Switched off, all are closed; switched on, all are open. Opening one while it is off switches it on for that one only.
create function private.requests_switch_to_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.competition_events set entries_open = new.registration_open
    where competition_id = new.id and entries_open is distinct from new.registration_open;
  return null;
end;
$$;
create function private.event_opens_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.competitions set registration_open = true where id = new.competition_id and not registration_open;
  return null;
end;
$$;
create function private.event_follows_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.entries_open := (select c.registration_open from public.competitions c where c.id = new.competition_id);
  return new;
end;
$$;
revoke all on function private.requests_switch_to_events() from public;
revoke all on function private.event_opens_requests() from public;
revoke all on function private.event_follows_requests() from public;

-- Only when a person moves the switch (depth 0), not when an event's box did.
create trigger requests_switch_to_events after update of registration_open on public.competitions
  for each row when (old.registration_open is distinct from new.registration_open and pg_trigger_depth() = 0)
  execute function private.requests_switch_to_events();
create trigger event_opens_requests after update of entries_open on public.competition_events
  for each row when (new.entries_open and not old.entries_open) execute function private.event_opens_requests();
create trigger event_follows_requests before insert on public.competition_events
  for each row execute function private.event_follows_requests();

-- Meets switched off before this.
update public.competition_events e set entries_open = false
  from public.competitions c where c.id = e.competition_id and not c.registration_open and e.entries_open;
