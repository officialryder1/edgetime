-- Athlete profiles: what an athlete or coach gives when they first sign in on the public site (names, date of birth,
-- sex, club or school) and which version of the terms they accepted, and when. One row per account, visible and
-- editable only by its owner; registering for competitions (next step) will copy what it needs into the organizer's
-- athlete records. The club is plain text: clubs belong to organizations, so the match is made at registration.

create table public.athlete_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  date_of_birth date not null check (date_of_birth between date '1900-01-01' and current_date),
  sex public.athlete_sex not null,
  club text check (club is null or char_length(btrim(club)) between 1 and 100),
  terms_version text not null check (char_length(terms_version) between 1 and 40),
  terms_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger athlete_profiles_set_updated_at
  before update on public.athlete_profiles
  for each row execute function private.set_updated_at();

alter table public.athlete_profiles enable row level security;

revoke all on public.athlete_profiles from anon, authenticated;
grant select on public.athlete_profiles to authenticated;
grant insert (user_id, first_name, last_name, date_of_birth, sex, club, terms_version, terms_accepted_at)
  on public.athlete_profiles to authenticated;
grant update (first_name, last_name, date_of_birth, sex, club, terms_version, terms_accepted_at)
  on public.athlete_profiles to authenticated;

create policy "athlete_profiles: own row only"
  on public.athlete_profiles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
