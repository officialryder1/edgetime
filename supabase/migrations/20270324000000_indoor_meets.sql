-- Track and field indoors or outdoors (client, 1 Jan 2027). The indoor rules follow when the client sends them.
alter table public.competitions
  add column indoor boolean not null default false,
  add constraint competitions_indoor_track check (not indoor or profile = 'track_and_field');
grant select (indoor) on public.competitions to anon, authenticated;
grant insert (indoor), update (indoor) on public.competitions to authenticated;
