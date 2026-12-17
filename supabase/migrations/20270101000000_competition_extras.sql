-- Quick wins from the Roster comparison: live stream link, sponsor, hide scratched entries on public pages.
alter table public.competitions
  add column stream_url text check (char_length(stream_url) <= 300 and stream_url ~ '^https://[^\s]+$'),
  add column sponsor_name text check (char_length(sponsor_name) between 1 and 120),
  add column sponsor_url text check (char_length(sponsor_url) <= 300 and sponsor_url ~ '^https://[^\s]+$'),
  add column hide_scratched boolean not null default false;

grant insert (stream_url, sponsor_name, sponsor_url, hide_scratched),
  update (stream_url, sponsor_name, sponsor_url, hide_scratched) on public.competitions to authenticated;
