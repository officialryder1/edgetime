-- Organizers read athletes but cannot change them (20270124000000_athletes_view_only). Run on dev with execute_sql; it
-- rolls back. Expect passed = total (10). Uses the dev Benin Open's organization and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare boss uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9'; support uuid := gen_random_uuid(); org uuid; a uuid; full_club uuid; empty_club uuid; n int;
begin
  select c.organization_id into org from public.competitions c where c.id = '616be094-533c-43fc-88b7-daa192e1f66a';
  insert into auth.users (id, email, aud, role) values (support, 'zz-support@example.test', 'authenticated', 'authenticated');
  insert into public.role_assignments (user_id, role) values (support, 'platform_admin');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.clubs (organization_id, name) values (org, 'Zz Full Club') returning id into full_club;
  insert into public.clubs (organization_id, name) values (org, 'Zz Empty Club') returning id into empty_club;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id)
    values (org, 'Zzada', 'Newman', 'female', '2003-05-06', full_club) returning id into a;
  insert into r values ('an organizer still adds athletes', a is not null);
  insert into r values ('and reads their details', (select date_of_birth = '2003-05-06' from public.athletes where id = a));
  update public.athletes set first_name = 'Changed' where id = a; get diagnostics n = row_count;
  insert into r values ('but cannot change them', n = 0);
  delete from public.athletes where id = a; get diagnostics n = row_count;
  insert into r values ('or delete them', n = 0);
  update public.clubs set name = 'Zz Renamed' where id = full_club; get diagnostics n = row_count;
  insert into r values ('or rename their club', n = 0);
  delete from public.clubs where id = full_club; get diagnostics n = row_count;
  insert into r values ('or remove a club with athletes in it', n = 0);
  delete from public.clubs where id = empty_club; get diagnostics n = row_count;
  insert into r values ('an empty club can go', n = 1);

  perform set_config('request.jwt.claims', json_build_object('sub', support, 'role', 'authenticated')::text, true);
  update public.athletes set first_name = 'Corrected' where id = a; get diagnostics n = row_count;
  insert into r values ('a platform admin corrects details', n = 1);
  delete from public.clubs where id = full_club;
  insert into r values ('removes a club and keeps its athletes', (select club_id is null from public.athletes where id = a));
  delete from public.athletes where id = a; get diagnostics n = row_count;
  insert into r values ('and deletes an athlete', n = 1);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
