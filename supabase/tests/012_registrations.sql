-- Registrations (migration 20261222000000_registrations). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000012a1'),  -- org admin
  ('ada', '00000000-0000-4000-8000-0000000012a2'),  -- athlete, born 2008, woman
  ('ben', '00000000-0000-4000-8000-0000000012a3'),  -- athlete, born 2000, man
  ('out', '00000000-0000-4000-8000-0000000012a4'),  -- signed in, no profile
  ('org', '00000000-0000-4000-8000-0000000012f1'),
  ('c1', null), ('c2', null), ('ag', null), ('evU', null), ('evM', null), ('evR', null), ('evX', null), ('club', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test12.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'ada', 'ben', 'out');
insert into public.organizations (id, name, slug, kind, created_by, verified_at)
values ((select v from t_ids where k = 'org'), 'Registration Test Club', 'registration-test-club-12', 'club', (select v from t_ids where k = 'oa'), now());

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

do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status, entries_close_at)
  values (pg_temp.id('org'), 'Open Meet', 'open-meet-t12', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', 'draft', now() + interval '20 days')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, entries_close_at)
  values (pg_temp.id('org'), 'Closed Meet', 'closed-meet-t12', 'track_and_field', 'club', now() + interval '30 days', now() + interval '30 days 8 hours', now() - interval '1 day')
  returning id into x; perform pg_temp.put('c2', x);
  insert into public.age_groups (competition_id, name, max_age) values (pg_temp.id('c1'), 'U20', 19) returning id into x; perform pg_temp.put('ag', x);
  insert into public.competition_events (competition_id, event_code, sex, age_group_id)
  values (pg_temp.id('c1'), '100m', 'women', pg_temp.id('ag')) returning id into x; perform pg_temp.put('evU', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c1'), '100m', 'men') returning id into x; perform pg_temp.put('evM', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c1'), '4x100m', 'women') returning id into x; perform pg_temp.put('evR', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c2'), '200m', 'women') returning id into x; perform pg_temp.put('evX', x);
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Lagos Striders') returning id into x; perform pg_temp.put('club', x);

  perform pg_temp.act_as('ada');
  insert into storage.objects (bucket_id, name) values ('profile-photos', (select auth.uid())::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, club, terms_version)
  values (pg_temp.id('ada'), 'Ada', 'Okon', '2008-05-14', 'female', 'lagos striders', 'demo-2026-12');
  perform pg_temp.act_as('ben');
  insert into storage.objects (bucket_id, name) values ('profile-photos', (select auth.uid())::text);
  insert into public.athlete_profiles (user_id, first_name, last_name, date_of_birth, sex, terms_version)
  values (pg_temp.id('ben'), 'Ben', 'Udo', '2000-01-01', 'male', 'demo-2026-12');
end $$;

do $$
declare n int; e text; r uuid;
begin
  perform pg_temp.act_as('ada');
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evU')));
  perform pg_temp.ok('a draft competition takes no registrations', e = 'competition_not_open', e);

  perform pg_temp.act_as('oa');
  update public.competitions set status = 'published' where id in (pg_temp.id('c1'), pg_temp.id('c2'));

  perform pg_temp.act_as('ada');
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('evU')]) into n;
  perform pg_temp.ok('an athlete asks to enter an event that fits', n = 1, n::text);
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('evU')]) into n;
  perform pg_temp.ok('asking twice adds nothing', n = 0, n::text);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evM')));
  perform pg_temp.ok('a men''s event is refused to a woman', e = 'wrong_sex_for_event', e);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evR')));
  perform pg_temp.ok('relays are refused', e = 'relays_need_teams', e);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c2'), pg_temp.id('evX')));
  perform pg_temp.ok('after the deadline registration is closed', e = 'registration_closed', e);
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evX')));
  perform pg_temp.ok('an event of another competition is refused', e = 'event_not_in_competition', e);
  e := pg_temp.err(format('insert into public.registrations (competition_id, competition_event_id, user_id) values (%L, %L, %L)', pg_temp.id('c1'), pg_temp.id('evU'), pg_temp.id('ada')));
  perform pg_temp.ok('athletes cannot write requests directly', e like 'permission denied%', e);

  e := pg_temp.err(format('update public.athlete_profiles set date_of_birth = %L where user_id = %L', '2009-01-01', pg_temp.id('ada')));
  perform pg_temp.ok('birth date is locked while a request is pending', e = 'details_locked', e);
  update public.athlete_profiles set terms_version = 'demo-2026-12' where user_id = pg_temp.id('ada');
  perform pg_temp.ok('new terms can still be accepted', true);

  perform pg_temp.act_as('ben');
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evU')));
  perform pg_temp.ok('a women''s event is refused to a man', e = 'wrong_sex_for_event', e);
  select public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('evM')]) into n;
  select count(*) into n from public.registrations;
  perform pg_temp.ok('an athlete sees only their own requests', n = 1, n::text);
  select count(*) into n from public.athlete_profiles;
  perform pg_temp.ok('athletes still see only their own profile', n = 1, n::text);
  delete from public.registrations where user_id = pg_temp.id('ben');
  get diagnostics n = row_count;
  perform pg_temp.ok('an athlete withdraws a pending request', n = 1, n::text);

  perform pg_temp.act_as('out');
  e := pg_temp.err(format('select public.register_for_events(%L, array[%L]::uuid[])', pg_temp.id('c1'), pg_temp.id('evM')));
  perform pg_temp.ok('no profile, no registration', e = 'profile_required', e);
  select id into r from public.registrations limit 1;
  perform pg_temp.ok('others do not see requests', r is null);

  perform pg_temp.act_as('oa');
  select count(*) into n from public.athlete_profiles;
  perform pg_temp.ok('the organizer sees the requesting athlete''s details', n = 1, n::text);
  select id into r from public.registrations where user_id = pg_temp.id('ada');
  perform public.decide_registration(r, true);
  select count(*) into n from public.entries e join public.athletes a on a.id = e.athlete_id
    where a.user_id = pg_temp.id('ada') and e.competition_event_id = pg_temp.id('evU') and a.club_id = pg_temp.id('club');
  perform pg_temp.ok('accepting adds the athlete, with their club, and an entry', n = 1, n::text);
  perform pg_temp.ok('the request shows it is accepted',
    (select status = 'accepted' and entry_id is not null from public.registrations where id = r));
  e := pg_temp.err(format('select public.decide_registration(%L, false)', r));
  perform pg_temp.ok('a decided request cannot be decided again', e = 'already_decided', e);

  perform pg_temp.act_as('ada');
  delete from public.registrations where id = r;
  get diagnostics n = row_count;
  perform pg_temp.ok('an accepted request cannot be withdrawn by the athlete', n = 0, n::text);
  e := pg_temp.err(format('select public.decide_registration(%L, true)', r));
  perform pg_temp.ok('athletes cannot decide', e = 'not_allowed', e);
end $$;

-- A declined request carries the organizer's note.
do $$
declare r uuid;
begin
  perform pg_temp.act_as('ben');
  perform public.register_for_events(pg_temp.id('c1'), array[pg_temp.id('evM')]);
  select id into r from public.registrations where user_id = pg_temp.id('ben');
  perform pg_temp.act_as('oa');
  perform public.decide_registration(r, false, '  Entry standard not met  ');
  perform pg_temp.act_as('ben');
  perform pg_temp.ok('a declined request shows the note to the athlete',
    (select status = 'declined' and note = 'Entry standard not met' from public.registrations where id = r));
  perform pg_temp.ok('after a decline the details stay locked',
    pg_temp.err(format('update public.athlete_profiles set last_name = %L where user_id = %L', 'Udoh', pg_temp.id('ben'))) = 'details_locked');
end $$;

reset role;
select pg_temp.ok('signed-out visitors have no access',
  not has_table_privilege('anon', 'public.registrations', 'select')
  and not has_function_privilege('anon', 'public.register_for_events(uuid, uuid[], uuid, uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.decide_registration(uuid, boolean, text)', 'execute'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
