-- Hurdle heights and the required picture (20270131000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); ath uuid := gen_random_uuid(); org uuid; m1 uuid; m2 uuid; ev uuid; e text; n integer;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, ath]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Hurdle Club', 'zz-hurdle-club-49', 'club', boss, now()) returning id into org;

  perform set_config('request.jwt.claims', json_build_object('sub', ath, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.athlete_profiles (user_id, first_name, last_name, sex, date_of_birth, terms_version) values (ath, 'Zzola', 'Quill', 'female', '2009-01-01', 'test');
    e := null;
  exception when others then e := sqlerrm; end;
  insert into r values ('no profile without a picture', e is not distinct from 'photo_required');
  insert into storage.objects (bucket_id, name) values ('profile-photos', ath::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, sex, date_of_birth, terms_version) values (ath, 'Zzola', 'Quill', 'female', '2009-01-01', 'test');
  insert into r values ('with a picture it saves', true);
  update public.athlete_profiles set terms_version = 'next' where user_id = ath;
  insert into r values ('new terms are still accepted', true);

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status) values
    (org, 'Zz One', 'zz-one-49', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days', 'published') returning id into m1;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status) values
    (org, 'Zz Two', 'zz-two-49', 'track_and_field', 'club', now() + interval '60 days', now() + interval '61 days', 'published') returning id into m2;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100mH', 'women') returning id into ev;
  insert into public.competition_events (competition_id, event_code, sex) values (m1, '100m', 'women');
  update public.competition_events set hurdle_cm = 76.2 where id = ev;
  insert into r values ('an organizer sets a height', (select hurdle_cm = 76.2 from public.competition_events where id = ev));
  begin
    update public.competition_events set hurdle_cm = 200 where id = ev; e := null;
  exception when check_violation then e := 'refused'; end;
  insert into r values ('an impossible height is refused', e is not distinct from 'refused');
  perform public.copy_competition_setup(m1, m2);
  insert into r values ('copying a meet keeps its height', (select count(*) = 1 from public.competition_events where competition_id = m2 and event_code = '100mH' and hurdle_cm = 76.2));
  insert into r values ('and gives the 100m none', (select hurdle_cm is null from public.competition_events where competition_id = m2 and event_code = '100m'));

  perform set_config('request.jwt.claims', json_build_object('sub', ath, 'role', 'authenticated')::text, true);
  update public.competition_events set hurdle_cm = 84 where id = ev;
  get diagnostics n = row_count;
  insert into r values ('an athlete cannot change it', n = 0);
end $$;
reset role;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where not ok) as failed from r;
rollback;
