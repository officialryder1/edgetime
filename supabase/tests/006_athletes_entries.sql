-- Tests for migration 20261216000000_athletes_entries. DEV ONLY; rolls back.
-- Every row of the final result must say pass = true.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',   '00000000-0000-4000-8000-0000000006a1'),  -- org admin
  ('cm',   '00000000-0000-4000-8000-0000000006a2'),  -- competition manager of c1 only
  ('co',   '00000000-0000-4000-8000-0000000006a3'),  -- coach (member, not an organizer)
  ('out',  '00000000-0000-4000-8000-0000000006a4'),  -- outsider
  ('oa2',  '00000000-0000-4000-8000-0000000006a5'),  -- admin of another organization
  ('org',  '00000000-0000-4000-8000-0000000006f1'),
  ('org2', '00000000-0000-4000-8000-0000000006f2'),
  ('c1', null), ('c2', null), ('ag', null),
  ('evU', null), ('evW', null), ('evM', null), ('evR', null), ('evX', null),
  ('club', null), ('club2', null),
  ('ada', null), ('bisi', null), ('chi', null), ('dayo', null), ('eke', null), ('far', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test6.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'cm', 'co', 'out', 'oa2');

insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Entries Test Club', 'entries-test-club', 'club', (select v from t_ids where k = 'oa'), now()),
  ((select v from t_ids where k = 'org2'), 'Other Test Club', 'other-test-club-6', 'club', (select v from t_ids where k = 'oa2'), now());
insert into public.role_assignments (user_id, role, organization_id)
values ((select v from t_ids where k = 'co'), 'coach', (select v from t_ids where k = 'org'));

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;

-- Setup as the org admin: two competitions, events, a club and athletes.
do $$
declare x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Entries Open', 'entries-open-t6', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into x; perform pg_temp.put('c1', x);
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Second Meet', 'second-meet-t6', 'track_and_field', 'club', '2027-05-01 09:00+01', '2027-05-01 18:00+01')
  returning id into x; perform pg_temp.put('c2', x);

  insert into public.age_groups (competition_id, name, max_age) values (pg_temp.id('c1'), 'U20', 19) returning id into x;
  perform pg_temp.put('ag', x);
  insert into public.competition_events (competition_id, event_code, sex, age_group_id)
  values (pg_temp.id('c1'), '100m', 'women', pg_temp.id('ag')) returning id into x; perform pg_temp.put('evU', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c1'), '100m', 'women') returning id into x; perform pg_temp.put('evW', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c1'), '100m', 'men') returning id into x; perform pg_temp.put('evM', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c1'), '4x100m', 'women') returning id into x; perform pg_temp.put('evR', x);
  insert into public.competition_events (competition_id, event_code, sex)
  values (pg_temp.id('c2'), '200m', 'women') returning id into x; perform pg_temp.put('evX', x);
end $$;

reset role;
insert into public.role_assignments (user_id, role, competition_id)
values ((select v from t_ids where k = 'cm'), 'competition_manager', (select v from t_ids where k = 'c1'));

do $$
declare n int; err text; x uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.clubs (organization_id, name, short_name, country_code)
  values (pg_temp.id('org'), 'Lagos Sprinters', 'LAGSP', 'NG') returning id into x; perform pg_temp.put('club', x);

  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id)
  values (pg_temp.id('org'), 'Ada', 'Okafor', 'female', '2008-06-01', pg_temp.id('club')) returning id into x; perform pg_temp.put('ada', x);
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth)
  values (pg_temp.id('org'), 'Bisi', 'Adeyemi', 'female', '2006-02-01') returning id into x; perform pg_temp.put('bisi', x);
  insert into public.athletes (organization_id, first_name, last_name, sex)
  values (pg_temp.id('org'), 'Chi', 'Eze', 'female') returning id into x; perform pg_temp.put('chi', x);
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, club_id)
  values (pg_temp.id('org'), 'Dayo', 'Bello', 'male', '2005-01-01', pg_temp.id('club')) returning id into x; perform pg_temp.put('dayo', x);
  -- not entered anywhere
  insert into public.athletes (organization_id, first_name, last_name, sex)
  values (pg_temp.id('org'), 'Gozi', 'Udo', 'female');
  perform pg_temp.ok('org admin adds a club and athletes', true);

  err := null;
  begin insert into public.athletes (organization_id, first_name, last_name, sex, created_by)
    values (pg_temp.id('org'), 'X', 'Y', 'male', pg_temp.id('out'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('client cannot set created_by', err = '42501', err);

  -- entries and their rules
  insert into public.entries (competition_id, competition_event_id, athlete_id, entry_mark)
  values (pg_temp.id('c1'), pg_temp.id('evU'), pg_temp.id('ada'), '11.92');
  insert into public.entries (competition_id, competition_event_id, athlete_id)
  values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('chi'));
  insert into public.entries (competition_id, competition_event_id, athlete_id)
  values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('bisi'));
  perform pg_temp.ok('eligible athletes are entered (U20 by age, open without a birth date)', true);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('dayo'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a man cannot enter a women''s event', err = 'wrong_sex_for_event', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evU'), pg_temp.id('bisi'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('a 21-year-old cannot enter U20', err = 'outside_age_group', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evU'), pg_temp.id('chi'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('age-group entry needs a birth date', err = 'date_of_birth_required', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evR'), pg_temp.id('ada'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('relays take no individual entries', err = 'relays_need_teams', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('ada'));
    insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('ada'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('the same athlete is entered once per event', err = '23505', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evX'), pg_temp.id('ada'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an event of another competition is refused', err = '23503', err);

  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id, entry_mark)
    values (pg_temp.id('c1'), pg_temp.id('evM'), pg_temp.id('dayo'), 'fast');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('entry mark must look like a time or a distance', err = '23514', err);

  insert into public.entries (competition_id, competition_event_id, athlete_id, entry_mark)
  values (pg_temp.id('c1'), pg_temp.id('evM'), pg_temp.id('dayo'), '10.81');
end $$;

-- Another organization's club and athlete
do $$
declare err text; x uuid;
begin
  perform pg_temp.act_as('oa2');
  insert into public.clubs (organization_id, name) values (pg_temp.id('org2'), 'Abuja Runners') returning id into x;
  perform pg_temp.put('club2', x);
  insert into public.athletes (organization_id, first_name, last_name, sex)
  values (pg_temp.id('org2'), 'Eke', 'Nwosu', 'female') returning id into x; perform pg_temp.put('eke', x);

  perform pg_temp.act_as('oa');
  err := null;
  begin insert into public.athletes (organization_id, first_name, last_name, sex, club_id)
    values (pg_temp.id('org'), 'Far', 'Club', 'male', pg_temp.id('club2'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a club of another organization cannot be chosen', err = '23503', err);
end $$;

reset role;
do $$
declare err text;
begin
  -- Even with full rights, an athlete of org2 cannot enter org's competition.
  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values ((select v from t_ids where k = 'c1'), (select v from t_ids where k = 'evW'), (select v from t_ids where k = 'eke'));
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('athlete of another organization cannot be entered', err = 'athlete_other_organization', err);
end $$;

-- Who sees what
do $$
declare n int; err text;
begin
  perform pg_temp.act_as('cm');
  select count(*) into n from public.athletes where organization_id = pg_temp.id('org');
  perform pg_temp.ok('competition manager sees only the athletes entered in the meet', n = 4, n::text);
  select count(*) into n from public.entries where competition_id = pg_temp.id('c1');
  perform pg_temp.ok('competition manager sees the entries', n = 4, n::text);
  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c1'), pg_temp.id('evW'), pg_temp.id('ada'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('competition manager cannot enter athletes', err = '42501', err);
  err := null;
  begin insert into public.entries (competition_id, competition_event_id, athlete_id)
    values (pg_temp.id('c2'), pg_temp.id('evX'), pg_temp.id('ada'));
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('competition manager cannot enter another competition', err = '42501', err);

  perform pg_temp.act_as('co');
  select count(*) into n from public.athletes where organization_id = pg_temp.id('org');
  perform pg_temp.ok('a coach member does not see birth dates (no athletes)', n = 0, n::text);

  perform pg_temp.act_as('oa2');
  select count(*) into n from public.athletes where organization_id = pg_temp.id('org');
  perform pg_temp.ok('another organization sees none of them', n = 0, n::text);

  perform pg_temp.act_as('out');
  select count(*) into n from public.entries where competition_id = pg_temp.id('c1');
  err := null;
  begin insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Sneaky Club');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('outsider sees no entries and cannot add clubs', n = 0 and err = '42501', n::text || ' ' || coalesce(err, ''));
end $$;

-- Bibs
do $$
declare n int; err text; nums text;
begin
  perform pg_temp.act_as('oa');
  insert into public.bibs (competition_id, athlete_id, number) values (pg_temp.id('c1'), pg_temp.id('chi'), 101);
  select public.allocate_bibs(pg_temp.id('c1'), 100, 'name') into n;
  select string_agg(a.first_name || '=' || b.number, ',' order by b.number) into nums
    from public.bibs b join public.athletes a on a.id = b.athlete_id where b.competition_id = pg_temp.id('c1');
  perform pg_temp.ok('bibs numbered by last name, skipping taken numbers', n = 3 and nums = 'Bisi=100,Chi=101,Dayo=102,Ada=103', n || ' ' || nums);

  select public.allocate_bibs(pg_temp.id('c1'), 100, 'name') into n;
  perform pg_temp.ok('running it again numbers nobody twice', n = 0, n::text);

  err := null;
  begin insert into public.bibs (competition_id, athlete_id, number) values (pg_temp.id('c2'), pg_temp.id('ada'), 102);
    insert into public.bibs (competition_id, athlete_id, number) values (pg_temp.id('c2'), pg_temp.id('bisi'), 102);
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('a bib number is used once per competition', err = '23505', err);

  delete from public.bibs where competition_id = pg_temp.id('c1');
  select public.allocate_bibs(pg_temp.id('c1'), 1, 'club') into n;
  select string_agg(a.first_name || '=' || b.number, ',' order by b.number) into nums
    from public.bibs b join public.athletes a on a.id = b.athlete_id where b.competition_id = pg_temp.id('c1');
  perform pg_temp.ok('club order groups club members first', nums = 'Dayo=1,Ada=2,Bisi=3,Chi=4', nums);

  perform pg_temp.act_as('out');
  err := null;
  begin perform public.allocate_bibs(pg_temp.id('c1'), 1, 'name');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('outsider cannot allocate bibs', err = '42501', err);

end $$;

-- Organizers no longer delete athletes or clubs with athletes in them (042), so these run with full rights.
reset role;
do $$
declare n int; err text;
begin
  err := null;
  begin delete from public.athletes where id = pg_temp.id('ada');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('an athlete with entries cannot be deleted', err = '23503', err);

  delete from public.clubs where id = pg_temp.id('club');
  select count(*) into n from public.athletes where club_id is not null and organization_id = pg_temp.id('org');
  perform pg_temp.ok('removing a club keeps its athletes, without a club', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('anon has no access to athletes, entries or bibs',
  not has_table_privilege('anon', 'public.athletes', 'select')
  and not has_table_privilege('anon', 'public.entries', 'select')
  and not has_table_privilege('anon', 'public.bibs', 'select')
  and not has_function_privilege('anon', 'public.allocate_bibs(uuid, integer, text, uuid)', 'execute'));
select pg_temp.ok('changes are audited',
  (select count(*) from public.audit_log where table_name in ('public.athletes', 'public.entries', 'public.bibs', 'public.clubs')) >= 10);

select n, name, pass, detail from t_results order by n;
rollback;
