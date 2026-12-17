-- Scoring (migration 20261230000000_scoring). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000019a1'),  -- org admin
  ('out', '00000000-0000-4000-8000-0000000019a2'),  -- no part in it
  ('org', '00000000-0000-4000-8000-0000000019f1'),
  ('c', null), ('d', null), ('f100', null), ('f200', null), ('frel', null), ('fd', null),
  ('clubX', null), ('clubY', null), ('t1', null), ('t2', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test19.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'out');
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'), 'Scoring Club', 'scoring-club-19', 'club', (select v from t_ids where k = 'oa'), now());

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;
create function pg_temp.put(k text, x uuid) returns void language sql as $$ update t_ids set v = x where k = $1 $$;
create function pg_temp.refused(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;

-- A competition (published or draft) with one-person approval; returns its id.
create function pg_temp.comp(slug text, published boolean) returns uuid language plpgsql as $$
declare c uuid;
begin
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id('org'), slug, slug, 'track_and_field', 'club', '2027-04-01 09:00+01', '2027-04-01 18:00+01',
          case when published then 'published' else 'draft' end::public.competition_status)
  returning id into c;
  update public.competitions set two_person_approval = false where id = c;
  return c;
end $$;

-- A women's final of this event in competition c; returns the final round's id.
create function pg_temp.final(c uuid, code text) returns uuid language plpgsql as $$
declare ev uuid;
begin
  insert into public.competition_events (competition_id, event_code, sex) values (c, code, 'women') returning id into ev;
  return (select id from public.event_rounds where competition_event_id = ev and kind = 'final');
end $$;

create function pg_temp.athlete(first text, club text) returns uuid language plpgsql as $$
declare x uuid;
begin
  insert into public.athletes (organization_id, first_name, last_name, sex, club_id)
  values (pg_temp.id('org'), first, 'Score', 'female', pg_temp.id(club)) returning id into x;
  return x;
end $$;

-- Puts these entries in one heat of round r with these marks; approves the heat if asked.
create function pg_temp.race(r uuid, entries uuid[], marks integer[], approve boolean) returns void language plpgsql as $$
declare h uuid; lanes jsonb := '[]'; res jsonb := '[]'; i int;
begin
  for i in 1 .. array_length(entries, 1) loop
    lanes := lanes || jsonb_build_object('entry', entries[i], 'position', i);
    res := res || jsonb_build_object('entry', entries[i], 'status', 'ok', 'mark', marks[i]);
  end loop;
  perform public.save_start_list(r, 8, jsonb_build_array(lanes));
  select id into h from public.heats where event_round_id = r and number = 1;
  perform public.save_heat_results(h, 0.5, res, null);
  if approve then insert into public.heat_approvals (event_round_id, heat_id) values (r, h); end if;
end $$;

create function pg_temp.enter(c uuid, r uuid, athlete uuid) returns uuid language plpgsql as $$
declare x uuid;
begin
  insert into public.entries (competition_id, competition_event_id, athlete_id)
  values (c, (select competition_event_id from public.event_rounds where id = r), athlete) returning id into x;
  return x;
end $$;

create function pg_temp.team(c uuid, r uuid, name text, runners uuid[]) returns uuid language plpgsql as $$
declare x uuid;
begin
  insert into public.entries (competition_id, competition_event_id, team_name)
  values (c, (select competition_event_id from public.event_rounds where id = r), name) returning id into x;
  perform public.save_relay_members(x, runners);
  return x;
end $$;

do $$
declare c uuid; d uuid; x uuid; a1 uuid; a2 uuid; b1 uuid;
begin
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Club X') returning id into x; perform pg_temp.put('clubX', x);
  insert into public.clubs (organization_id, name) values (pg_temp.id('org'), 'Club Y') returning id into x; perform pg_temp.put('clubY', x);

  perform pg_temp.act_as('oa');
  c := pg_temp.comp('scoring-meet-19', true); perform pg_temp.put('c', c);
  d := pg_temp.comp('scoring-draft-19', false); perform pg_temp.put('d', d);
  perform pg_temp.put('f100', pg_temp.final(c, '100m'));
  perform pg_temp.put('f200', pg_temp.final(c, '200m'));
  perform pg_temp.put('frel', pg_temp.final(c, '4x100m'));
  perform pg_temp.put('fd', pg_temp.final(d, '100m'));

  a1 := pg_temp.athlete('Ada', 'clubX');
  a2 := pg_temp.athlete('Bisi', 'clubY');
  b1 := pg_temp.athlete('Chi', 'clubX');
  -- 100m final, official.
  perform pg_temp.race(pg_temp.id('f100'), array[pg_temp.enter(c, pg_temp.id('f100'), a1), pg_temp.enter(c, pg_temp.id('f100'), a2)], array[11500, 11800], true);
  -- 200m final, results in but not approved: not scored yet.
  perform pg_temp.race(pg_temp.id('f200'), array[pg_temp.enter(c, pg_temp.id('f200'), b1)], array[24000], false);
  -- Draft meet, official: still hidden from the public.
  perform pg_temp.race(pg_temp.id('fd'), array[pg_temp.enter(d, pg_temp.id('fd'), a1)], array[11600], true);

  -- Relay: team 1 all Club X, team 2 mixed clubs.
  perform pg_temp.put('t1', pg_temp.team(c, pg_temp.id('frel'), 'Club X A', array[
    pg_temp.athlete('R1', 'clubX'), pg_temp.athlete('R2', 'clubX'), pg_temp.athlete('R3', 'clubX'), pg_temp.athlete('R4', 'clubX')]));
  perform pg_temp.put('t2', pg_temp.team(c, pg_temp.id('frel'), 'Mixed Team', array[
    pg_temp.athlete('M1', 'clubX'), pg_temp.athlete('M2', 'clubY'), pg_temp.athlete('M3', 'clubY'), pg_temp.athlete('M4', 'clubY')]));
  perform pg_temp.race(pg_temp.id('frel'), array[pg_temp.id('t1'), pg_temp.id('t2')], array[45000, 46000], true);
end $$;

do $$
declare n int;
begin
  perform pg_temp.act_as('anon');
  select count(*) into n from public.competition_scoring(pg_temp.id('c'));
  perform pg_temp.ok('anon gets the official finals only (100m two, relay two; 200m not approved)', n = 4, n::text);
  perform pg_temp.ok('individual rows carry the athlete and club',
    exists (select 1 from public.competition_scoring(pg_temp.id('c')) s where s.first_name = 'Ada' and s.club = 'Club X' and s.athlete_id is not null and s.mark = 11500 and not s.relay));
  perform pg_temp.ok('a relay whose four runners share a club scores for that club',
    (select club from public.competition_scoring(pg_temp.id('c')) s where s.entry_id = pg_temp.id('t1')) = 'Club X');
  perform pg_temp.ok('a relay of mixed clubs has no club',
    exists (select 1 from public.competition_scoring(pg_temp.id('c')) s where s.entry_id = pg_temp.id('t2') and s.club is null and s.team_name = 'Mixed Team' and s.relay));
  select count(*) into n from public.competition_scoring(pg_temp.id('d'));
  perform pg_temp.ok('anon sees nothing of a draft competition', n = 0, n::text);
end $$;

do $$
declare n int;
begin
  perform pg_temp.act_as('oa');
  perform pg_temp.ok('the default points table is 8 down to 1',
    (select scoring_points from public.competitions where id = pg_temp.id('c')) = '{8,7,6,5,4,3,2,1}'::smallint[]);
  update public.competitions set scoring_points = '{10,8,6,5,4,3,2,1}' where id = pg_temp.id('c');
  perform pg_temp.ok('a manager changes the points table',
    (select scoring_points from public.competitions where id = pg_temp.id('c')) = '{10,8,6,5,4,3,2,1}'::smallint[]);
  perform pg_temp.ok('no scoring is an empty table', not pg_temp.refused(format(
    'update public.competitions set scoring_points = ''{}'' where id = %L', pg_temp.id('c'))));
  perform pg_temp.ok('zero points for a place is refused', pg_temp.refused(format(
    'update public.competitions set scoring_points = ''{5,0}'' where id = %L', pg_temp.id('c'))));
  perform pg_temp.ok('more than 12 scoring places is refused', pg_temp.refused(format(
    'update public.competitions set scoring_points = ''{13,12,11,10,9,8,7,6,5,4,3,2,1}'' where id = %L', pg_temp.id('c'))));

  perform pg_temp.act_as('out');
  update public.competitions set scoring_points = '{1}' where id = pg_temp.id('c');
  get diagnostics n = row_count;
  perform pg_temp.ok('someone with no part in the meet cannot change it', n = 0, n::text);
end $$;

reset role;
select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
