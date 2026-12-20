-- Meet page extras (Roster comparison): a sponsor logo and a news feed per competition.
-- competitions.sponsor_logo_path: an image in the public storage bucket competition-banners, under the competition's
--   id like the banner, so the bucket's existing rules apply (anyone views, the meet's managers write).
-- competition_posts: short news the meet's managers post (timetable changes, weather, results ready). Anyone who may
--   see the competition reads them, on its public News tab; managers write, change and remove them.

alter table public.competitions add column sponsor_logo_path text check (char_length(sponsor_logo_path) <= 200);
grant update (sponsor_logo_path) on public.competitions to authenticated;

create table public.competition_posts (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index competition_posts_competition_idx on public.competition_posts (competition_id, created_at desc);
create index competition_posts_created_by_idx on public.competition_posts (created_by);

create trigger competition_posts_set_updated_at before update on public.competition_posts
  for each row execute function private.set_updated_at();
create trigger competition_posts_audit after insert or update or delete on public.competition_posts
  for each row execute function private.audit_row();

alter table public.competition_posts enable row level security;
revoke all on public.competition_posts from anon, authenticated;
grant select on public.competition_posts to anon, authenticated;
grant insert (competition_id, title, body) on public.competition_posts to authenticated;
grant update (title, body) on public.competition_posts to authenticated;
grant delete on public.competition_posts to authenticated;

create policy "competition_posts: whoever sees the competition reads them"
  on public.competition_posts for select to anon, authenticated using (private.can_view_competition(competition_id));
create policy "competition_posts: managers post"
  on public.competition_posts for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "competition_posts: managers change them"
  on public.competition_posts for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "competition_posts: managers remove them"
  on public.competition_posts for delete to authenticated using (private.can_manage_competition(competition_id));
