-- The shared club list (20270119000000_club_directory). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (12). Uses the dev Benin Open's organization and the coach f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9'; org uuid; a1 uuid; a2 uuid; a3 uuid; reg uuid; dir uuid; own uuid;
begin
  select c.organization_id into org from public.competitions c where c.id = '616be094-533c-43fc-88b7-daa192e1f66a';
  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.managed_athletes (first_name, last_name, sex, date_of_birth, club) values
    ('Test', 'One', 'male', '2007-01-01', 'Zz King''s  College'), ('Test', 'Two', 'male', '2007-01-01', 'ZZ KINGS COLLEGE'), ('Test', 'Three', 'male', '2007-01-01', null);
  select id into a1 from public.managed_athletes where last_name = 'One' and first_name = 'Test';
  select id into a2 from public.managed_athletes where last_name = 'Two' and first_name = 'Test';
  select id into a3 from public.managed_athletes where last_name = 'Three' and first_name = 'Test';
  insert into r values ('a new club joins the list once', (select count(*) from public.club_directory where name ilike 'zz king%') = 1);
  insert into r values ('both athletes take the list''s spelling', (select count(*) from public.managed_athletes where id in (a1, a2) and club = 'Zz King''s College') = 2);
  insert into r values ('no club stays no club', (select club is null and directory_id is null from public.managed_athletes where id = a3));
  begin insert into public.club_directory (name) values ('Direct'); insert into r values ('nobody writes to the list directly', false);
  exception when insufficient_privilege then insert into r values ('nobody writes to the list directly', true); end;
  begin perform created_by from public.club_directory; insert into r values ('who added a club is not shown', false);
  exception when insufficient_privilege then insert into r values ('who added a club is not shown', true); end;
  begin insert into public.managed_athletes (first_name, last_name, sex, date_of_birth, club) values ('T', 'Bad', 'male', '2007-01-01', '--'); insert into r values ('a name without letters is refused', false);
  exception when check_violation then insert into r values ('a name without letters is refused', true); end;
  begin update public.managed_athletes set club = 'Other School' where id = a1; insert into r values ('the club still locks', false);
  exception when check_violation then insert into r values ('the club still locks', sqlerrm = 'details_locked'); end;
  reset role;

  select directory_id into dir from public.managed_athletes where id = a1;
  reg := private.registry_athlete(org, null, a1);
  perform private.registry_athlete(org, null, a2);
  insert into r values ('an accepted athlete brings their club along', (select c.directory_id = dir from public.athletes a join public.clubs c on c.id = a.club_id where a.id = reg));
  insert into r values ('and the organizer gets that club once, with both players',
    (select count(*) from public.clubs where organization_id = org and directory_id = dir) = 1
    and (select count(*) from public.athletes a join public.clubs c on c.id = a.club_id where c.directory_id = dir) = 2);
  insert into public.clubs (organization_id, name) values (org, 'Zz Own Club') returning id into own;
  update public.athletes set club_id = own where id = reg;
  perform private.registry_athlete(org, null, a1);
  insert into r values ('the organizer''s own choice stays', (select club_id = own from public.athletes where id = reg));
  begin insert into public.clubs (organization_id, name) values (org, 'zz own-club'); insert into r values ('an organizer cannot add a club twice', false);
  exception when unique_violation then insert into r values ('an organizer cannot add a club twice', true); end;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  begin perform name from public.club_directory; insert into r values ('visitors cannot read the list', false);
  exception when insufficient_privilege then insert into r values ('visitors cannot read the list', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where not ok) failed from r;
rollback;
