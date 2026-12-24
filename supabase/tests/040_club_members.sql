-- Club members (20270122000000_club_members). Run on dev with execute_sql; it rolls back. Expect passed = total (18).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  boss uuid := gen_random_uuid(); ath uuid := gen_random_uuid(); coach uuid := gen_random_uuid(); staff uuid := gen_random_uuid();
  org uuid; org2 uuid; kid uuid; other uuid; n integer; s text;
begin
  insert into auth.users (id, email, raw_user_meta_data) select u, u || '@example.test', '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, ath, coach, staff]) u;
  insert into public.role_assignments (user_id, role) values (staff, 'platform_admin');
  insert into public.athlete_profiles (user_id, first_name, last_name, sex, date_of_birth, club, terms_version) values (ath, 'Zzola', 'Quill', 'female', '2009-01-01', 'Zz Hill School', 'test');
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club) values (coach, 'Zzkid', 'Quill', 'male', '2010-01-01', 'zz hill school') returning id into kid;
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth, club) values (coach, 'Zzother', 'Quill', 'male', '2010-01-01', 'Zz Other School') returning id into other;

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  insert into public.organizations (name, slug, kind, country_code, created_by) values ('Zz Hill School', 'zz-hill-school', 'school', 'NG', boss) returning id into org;
  execute 'set local role authenticated';
  begin perform * from public.club_people(org); insert into r values ('an unverified club sees nobody', false);
  exception when insufficient_privilege then insert into r values ('an unverified club sees nobody', true); end;
  insert into r values ('and is not a club account', not exists (select 1 from public.my_club_accounts()));
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role','authenticated')::text, true);
  update public.organizations set verified_at = now() where id = org;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('once verified it sees who names it, all waiting', (select count(*) = 2 and bool_and(p.status = 'waiting') from public.club_people(org) p));
  insert into r values ('and how many wait', (select waiting from public.my_club_accounts() where organization_id = org) = 2);
  update public.organizations set name = 'Zz Other School' where id = org;
  insert into r values ('a rename does not reach another school''s athletes', (select count(*) = 2 from public.club_people(org)) and not exists (select 1 from public.club_people(org) p where p.value = 'managed:' || other));
  n := public.decide_club_people(org, array['account:' || ath, 'managed:' || kid, 'managed:' || other], true);
  insert into r values ('it accepts only its own athletes', n = 2 and (select count(*) = 2 from public.club_people(org) p where p.status = 'accepted'));
  n := public.decide_club_people(org, array['managed:' || kid], false);
  insert into r values ('and can change its mind', n = 1 and (select p.status from public.club_people(org) p where p.value = 'managed:' || kid) = 'declined');
  begin perform 1 from public.club_members; insert into r values ('the table itself is closed', false);
  exception when insufficient_privilege then insert into r values ('the table itself is closed', true); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', ath, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('the athlete sees they are a member', (select c.status = 'accepted' and c.managed_athlete_id is null from public.my_clubs() c));
  begin perform * from public.club_people(org); insert into r values ('athletes cannot see the club''s list', false);
  exception when insufficient_privilege then insert into r values ('athletes cannot see the club''s list', true); end;
  begin perform public.decide_club_people(org, array['account:' || ath], true); insert into r values ('or accept themselves', false);
  exception when insufficient_privilege then insert into r values ('or accept themselves', true); end;
  begin perform public.leave_club(kid); insert into r values ('or act for someone else''s athlete', false);
  exception when insufficient_privilege then insert into r values ('or act for someone else''s athlete', true); end;
  perform public.leave_club();
  insert into r values ('they can leave', (select c.status from public.my_clubs() c) = 'left');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  insert into r values ('and the club no longer sees them', not exists (select 1 from public.club_people(org) p where p.value = 'account:' || ath) and public.decide_club_people(org, array['account:' || ath], true) = 0);
  perform set_config('request.jwt.claims', json_build_object('sub', ath, 'role','authenticated')::text, true);
  perform public.leave_club(null, false);
  insert into r values ('and ask again', (select c.status from public.my_clubs() c) = 'waiting');

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  perform public.leave_club(kid); perform public.leave_club(kid, false);
  insert into r values ('a declined athlete stays declined; a club without an account shows nothing', (select string_agg(c.status, ',') from public.my_clubs() c) = 'declined');

  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role','authenticated')::text, true);
  insert into public.organizations (name, slug, kind, country_code, created_by) values ('Zz Hill School', 'zz-hill-two', 'school', 'NG', boss) returning id into org2;
  update public.organizations set verified_at = now() where id = org2;
  insert into r values ('a second account with the same name does not take the club over', not exists (select 1 from public.club_people(org2)));
  update public.organizations set verified_at = null where id = org;
  insert into r values ('removing verification closes the link', not exists (select 1 from public.club_directory d where d.organization_id = org));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
