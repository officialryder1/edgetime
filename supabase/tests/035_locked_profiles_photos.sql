-- Locked athlete details, phone and pictures (migration 20270117000000). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000035a1'),  -- organizer of the meet
  ('at',  '00000000-0000-4000-8000-0000000035a2'),  -- athlete (and coach)
  ('ot',  '00000000-0000-4000-8000-0000000035a3'),  -- organizer elsewhere
  ('pa',  '00000000-0000-4000-8000-0000000035a4'),  -- platform admin
  ('org', '00000000-0000-4000-8000-0000000035f1'),
  ('org2','00000000-0000-4000-8000-0000000035f2'),
  ('c1', null), ('ev1', null), ('kid', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test35.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'at', 'ot', 'pa');
insert into public.role_assignments (user_id, role) select v, 'platform_admin' from t_ids where k = 'pa';
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Lock Test Club', 'lock-test-club-35', 'club', (select v from t_ids where k = 'oa'), now()),
  ((select v from t_ids where k = 'org2'), 'Other Test Club', 'other-test-club-35', 'club', (select v from t_ids where k = 'ot'), now());

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;
create function pg_temp.err(sql text) returns text language plpgsql as $$
begin execute sql; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.photos(who text) returns int language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'profile-photos' and name = pg_temp.id(who)::text;
$$;

do $$
declare x uuid; e text; n int; col text;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), 'Lock Meet', 'lock-meet-t35', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', 'published')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competition_events (competition_id, event_code, sex) values (x, '100m', 'women') returning id into x; perform pg_temp.put('ev1', x);

  -- An athlete with no entries at all.
  perform pg_temp.act_as('at');
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, club, terms_version, country_code)
  values (pg_temp.id('at'), 'Ada', 'Okon', '2006-05-14', 'female', 'Lagos Striders', 'demo-2026-12', 'NG');
  perform pg_temp.ok('the account takes the athlete''s name', (select full_name = 'Ada Okon' from public.profiles where id = pg_temp.id('at')));
  foreach col in array array['first_name = ''X''', 'last_name = ''X''', 'date_of_birth = ''2007-01-01''', 'sex = ''male''', 'club = null', 'country_code = ''GH'''] loop
    e := pg_temp.err(format('update public.athlete_profiles set %s where user_id = %L', col, pg_temp.id('at')));
    perform pg_temp.ok('own details are locked at once: ' || col, e = 'details_locked', e);
  end loop;
  e := pg_temp.err(format('update public.athlete_profiles set terms_version = %L where user_id = %L', 'next', pg_temp.id('at')));
  perform pg_temp.ok('new terms can still be accepted', e is null, e);

  e := pg_temp.err(format('update public.profiles set full_name = %L where id = %L', 'Someone Else', pg_temp.id('at')));
  perform pg_temp.ok('the account name is locked too', e = 'details_locked', e);
  e := pg_temp.err(format('update public.profiles set phone = %L where id = %L', '+2348000000001', pg_temp.id('at')));
  perform pg_temp.ok('a phone number is given once', e is null, e);
  e := pg_temp.err(format('update public.profiles set phone = %L where id = %L', '+2348000000002', pg_temp.id('at')));
  perform pg_temp.ok('and then locked', e = 'details_locked', e);
  e := pg_temp.err(format('update public.profiles set phone = null where id = %L', pg_temp.id('at')));
  perform pg_temp.ok('and cannot be cleared', e = 'details_locked', e);

  -- A coach's athlete.
  insert into public.managed_athletes (first_name, last_name, date_of_birth, sex, club) values ('Bola', 'Ade', '2010-02-02', 'female', 'Kings') returning id into x;
  perform pg_temp.put('kid', x);
  foreach col in array array['first_name = ''X''', 'club = ''Queens''', 'country_code = ''GH'''] loop
    e := pg_temp.err(format('update public.managed_athletes set %s where id = %L', col, x));
    perform pg_temp.ok('a coach''s athlete is locked at once: ' || col, e = 'details_locked', e);
  end loop;

  -- Someone with no athlete profile keeps editing their account.
  perform pg_temp.act_as('oa');
  e := pg_temp.err(format('update public.profiles set full_name = %L, phone = %L where id = %L', 'New Name', '+2348000000003', pg_temp.id('oa')));
  e := coalesce(e, pg_temp.err(format('update public.profiles set phone = null where id = %L', pg_temp.id('oa'))));
  perform pg_temp.ok('organizers still edit their own account', e is null, e);
end $$;

-- Pictures.
do $$
declare e text; n int;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  perform pg_temp.act_as('at');
  e := pg_temp.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'profile-photos', pg_temp.id('oa')));
  perform pg_temp.ok('nobody adds a picture for someone else', e like '%row-level security%', e);
  insert into storage.objects (bucket_id, name) values ('profile-photos', pg_temp.id('at')::text);
  perform pg_temp.ok('an athlete adds and sees their picture', pg_temp.photos('at') = 1);
  delete from storage.objects where bucket_id = 'profile-photos' and name = pg_temp.id('at')::text;
  update storage.objects set metadata = '{}' where bucket_id = 'profile-photos' and name = pg_temp.id('at')::text;
  get diagnostics n = row_count;
  perform pg_temp.ok('and can neither remove nor replace it', n = 0 and pg_temp.photos('at') = 1, n::text);

  perform pg_temp.act_as('oa');
  perform pg_temp.ok('an organizer does not see it before the athlete asks to enter', pg_temp.photos('at') = 0);
  insert into storage.objects (bucket_id, name) values ('profile-photos', pg_temp.id('oa')::text);
  delete from storage.objects where bucket_id = 'profile-photos' and name = pg_temp.id('oa')::text;
  perform pg_temp.ok('an organizer can remove their own', pg_temp.photos('oa') = 0);

  perform pg_temp.act_as('at');
  perform public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1')], pg_temp.id('kid'));
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('a coach''s picture is not shown for their athlete''s request', pg_temp.photos('at') = 0);
  perform pg_temp.act_as('at');
  perform public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('ev1')]);
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the meet''s organizer sees it once the athlete asks', pg_temp.photos('at') = 1);
  perform pg_temp.act_as('ot');
  perform pg_temp.ok('other organizers do not', pg_temp.photos('at') = 0);
end $$;

-- Support.
do $$
declare e text; n int;
begin
  perform pg_temp.act_as('pa');
  update public.athlete_profiles set last_name = 'Okonjo' where user_id = pg_temp.id('at');
  perform pg_temp.ok('support corrects an athlete, and the account name follows', (select full_name = 'Ada Okonjo' from public.profiles where id = pg_temp.id('at')));
  update public.managed_athletes set club = 'Queens' where id = pg_temp.id('kid');
  update public.profiles set phone = '+2348000000009' where id = pg_temp.id('at');
  perform pg_temp.ok('and a coach''s athlete and a phone number',
    (select club = 'Queens' from public.managed_athletes where id = pg_temp.id('kid')) and (select phone = '+2348000000009' from public.profiles where id = pg_temp.id('at')));
  select count(*) into n from public.audit_log where actor_id = pg_temp.id('pa') and table_name in ('public.athlete_profiles', 'public.managed_athletes');
  perform pg_temp.ok('both corrections are in the audit log', n = 2, n::text);
  delete from storage.objects where bucket_id = 'profile-photos' and name = pg_temp.id('at')::text;
  perform pg_temp.ok('support removes a picture', pg_temp.photos('at') = 0);
  perform pg_temp.act_as('at');
  insert into storage.objects (bucket_id, name) values ('profile-photos', pg_temp.id('at')::text);
  perform pg_temp.ok('after which the athlete adds a new one', pg_temp.photos('at') = 1);

  perform pg_temp.act_as('ot');
  update public.athlete_profiles set last_name = 'Z';
  get diagnostics n = row_count;
  perform pg_temp.ok('nobody else corrects', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('pictures are private', (select not public from storage.buckets where id = 'profile-photos'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
