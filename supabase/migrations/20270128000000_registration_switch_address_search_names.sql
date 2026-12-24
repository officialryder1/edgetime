-- Three settings on the Details page.
-- registration_open: off stops athletes and coaches from asking to enter, whatever the closing day says. Organizers
--   still add athletes themselves and decide requests already sent.
-- street_address, postal_code: shown with the venue on the public About page.
-- search_names: other names people type for the meet, one per line. Searched, never shown on a page.

alter table public.competitions
  add column registration_open boolean not null default true,
  add column street_address text check (char_length(street_address) between 1 and 200),
  add column postal_code text check (char_length(postal_code) between 1 and 20),
  add column search_names text check (char_length(search_names) between 1 and 500);

grant insert (registration_open, street_address, postal_code, search_names),
      update (registration_open, street_address, postal_code, search_names)
  on public.competitions to authenticated;

-- Every request, for one athlete, a whole team or a relay, is inserted into registrations, so the switch is checked here once.
create or replace function private.guard_registration_visible()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.competition_events e where e.id = new.competition_event_id and e.hidden) then
    raise exception 'event_hidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.competitions c where c.id = new.competition_id and not c.registration_open) then
    raise exception 'registration_closed' using errcode = '23514';
  end if;
  return new;
end;
$$;
