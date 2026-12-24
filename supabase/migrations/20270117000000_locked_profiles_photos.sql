-- Client feedback 2026-12-24. An athlete's details (their own, and those of a coach's athletes) lock as soon as they are
-- saved, as do the phone number and the profile picture; EdgeTime's platform admins correct them on request. Pictures
-- are private: the athlete, organizers of meets they asked to enter, and platform admins see them.

------------------------------------------------------------------------------------------
-- Athlete details: one lock for athlete_profiles and managed_athletes
------------------------------------------------------------------------------------------
create or replace function private.lock_athlete_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- No signed-in user means maintenance from the SQL console; the Data API never gets this far without one.
  if (new.first_name, new.last_name, new.sex, new.date_of_birth, new.club, new.country_code) is distinct from
     (old.first_name, old.last_name, old.sex, old.date_of_birth, old.club, old.country_code)
     and (select auth.uid()) is not null and not private.is_platform_admin() then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger managed_athletes_lock_details on public.managed_athletes;
create trigger managed_athletes_lock_details
  before update on public.managed_athletes
  for each row execute function private.lock_athlete_details();
drop function private.lock_managed_athlete_details();

------------------------------------------------------------------------------------------
-- The account of an athlete: its name is the athlete's name, and the phone number is given once
------------------------------------------------------------------------------------------
create function private.sync_athlete_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p set full_name = new.first_name || ' ' || new.last_name
    where p.id = new.user_id and p.full_name is distinct from new.first_name || ' ' || new.last_name;
  return null;
end;
$$;
revoke all on function private.sync_athlete_name() from public;

create trigger athlete_profiles_sync_name
  after insert or update of first_name, last_name on public.athlete_profiles
  for each row execute function private.sync_athlete_name();

create function private.lock_athlete_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare athlete_name text;
begin
  if (select auth.uid()) is null or private.is_platform_admin() then return new; end if;
  select a.first_name || ' ' || a.last_name into athlete_name from public.athlete_profiles a where a.user_id = old.id;
  if athlete_name is not null and (
    (new.full_name is distinct from old.full_name and new.full_name is distinct from athlete_name)
    or (old.phone is not null and new.phone is distinct from old.phone)
  ) then
    raise exception 'details_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.lock_athlete_account() from public;

create trigger profiles_lock_athlete
  before update on public.profiles
  for each row execute function private.lock_athlete_account();

------------------------------------------------------------------------------------------
-- Support: platform admins see and correct, and every correction is in the audit log
------------------------------------------------------------------------------------------
create policy "athlete_profiles: platform admins see all"
  on public.athlete_profiles for select to authenticated using ((select private.is_platform_admin()));
create policy "athlete_profiles: platform admins correct"
  on public.athlete_profiles for update to authenticated
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));
create policy "managed_athletes: platform admins see all"
  on public.managed_athletes for select to authenticated using ((select private.is_platform_admin()));
create policy "managed_athletes: platform admins correct"
  on public.managed_athletes for update to authenticated
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));
create policy "profiles: platform admins correct"
  on public.profiles for update to authenticated
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));

create trigger athlete_profiles_audit
  after update of first_name, last_name, sex, date_of_birth, club, country_code on public.athlete_profiles
  for each row when ((new.first_name, new.last_name, new.sex, new.date_of_birth, new.club, new.country_code) is distinct from
                     (old.first_name, old.last_name, old.sex, old.date_of_birth, old.club, old.country_code))
  execute function private.audit_row();
create trigger managed_athletes_audit
  after update of first_name, last_name, sex, date_of_birth, club, country_code on public.managed_athletes
  for each row when ((new.first_name, new.last_name, new.sex, new.date_of_birth, new.club, new.country_code) is distinct from
                     (old.first_name, old.last_name, old.sex, old.date_of_birth, old.club, old.country_code))
  execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Profile pictures: private bucket, one file per account, named by the account's id
------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 1048576, array['image/jpeg']);

create policy "profile-photos: owner, their organizers and platform admins see"
  on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos' and (
    name = (select auth.uid())::text
    or (select private.is_platform_admin())
    or exists (
      select 1 from public.registrations r
      where r.user_id::text = objects.name and r.managed_athlete_id is null and r.team_name is null
        and private.can_manage_competition(r.competition_id)
    )
  ));
create policy "profile-photos: owner adds"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and name = (select auth.uid())::text);
-- No update policy: a picture is never overwritten. Athletes keep theirs; organizers may remove their own and add another.
create policy "profile-photos: platform admins remove, organizers their own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and (
    (select private.is_platform_admin())
    or (name = (select auth.uid())::text
        and not exists (select 1 from public.athlete_profiles a where a.user_id = (select auth.uid())))
  ));
