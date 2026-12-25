-- Athlete profiles (migration 20261221000000_athlete_profiles). Run on dev with execute_sql; everything is rolled back.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-8000-0000000011a1', 'ath@test11.edgetime.invalid', now(), '{"full_name":"Test Ath"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000011a2', 'other@test11.edgetime.invalid', now(), '{"full_name":"Test Other"}', 'authenticated', 'authenticated');

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;

do $$
declare n int;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000011a1');
  insert into storage.objects (bucket_id, name) values ('profile-photos', (select auth.uid())::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, club, terms_version)
  values ('00000000-0000-4000-8000-0000000011a1', 'Ada', 'Okon', '2008-05-14', 'female', 'Lagos Striders', 'demo-2026-12');
  perform pg_temp.ok('an athlete saves their own profile', true);

  update public.athlete_profiles set terms_version = 'next' where user_id = '00000000-0000-4000-8000-0000000011a1';
  perform pg_temp.ok('and accepts new terms (details lock: test 035)', (select terms_version = 'next' from public.athlete_profiles where user_id = '00000000-0000-4000-8000-0000000011a1'));

  begin
    insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
    values ('00000000-0000-4000-8000-0000000011a2', 'X', 'Y', '2000-01-01', 'male', 'demo-2026-12');
    perform pg_temp.ok('nobody writes a profile for someone else', false);
  exception when insufficient_privilege then
    perform pg_temp.ok('nobody writes a profile for someone else', true);
  end;

  begin
    insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
    values ('00000000-0000-4000-8000-0000000011a1', 'Ada', 'Okon', current_date + 1, 'female', 'demo-2026-12');
    perform pg_temp.ok('a birth date in the future is refused', false);
  exception when check_violation or unique_violation then
    perform pg_temp.ok('a birth date in the future is refused', true);
  end;

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000011a2');
  select count(*) into n from public.athlete_profiles;
  perform pg_temp.ok('others cannot see it', n = 0, n::text);
  update public.athlete_profiles set first_name = 'Z';
  get diagnostics n = row_count;
  perform pg_temp.ok('others cannot change it', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('signed-out visitors have no access',
  not has_table_privilege('anon', 'public.athlete_profiles', 'select'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
