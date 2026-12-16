-- Personal and season bests (migration 20261228000000_round_bests). DEV ONLY; everything is rolled back.
-- The final row must show passed = total.
begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',   '00000000-0000-4000-8000-0000000017a1'),  -- admin of both organizations
  ('acct', '00000000-0000-4000-8000-0000000017a2'),  -- an athlete's own account, registered with both organizations
  ('org',  '00000000-0000-4000-8000-0000000017f1'),
  ('org2', '00000000-0000-4000-8000-0000000017f2'),
  ('a1', null), ('a2', null), ('a3', null), ('b1', null),
  ('fH', null), ('fF', null), ('dr', null);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test17.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'acct');
insert into public.organizations (id, name, slug, kind, created_by, verified_at) values
  ((select v from t_ids where k = 'org'),  'Bests Club',  'bests-club-17',  'club', (select v from t_ids where k = 'oa'), now()),
  ((select v from t_ids where k = 'org2'), 'Other Bests', 'other-bests-17', 'club', (select v from t_ids where k = 'oa'), now());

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

-- A women's 100m in a competition: returns the final's id, timed at p_at. The competition is created published
-- (or draft), with one-person approval so the admin can approve.
create function pg_temp.meet(org text, slug text, at timestamptz, published boolean) returns uuid language plpgsql as $$
declare c uuid; ev uuid; r uuid;
begin
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, status)
  values (pg_temp.id(org), slug, slug, 'track_and_field', 'club', at - interval '1 hour', at + interval '8 hours',
          case when published then 'published' else 'draft' end::public.competition_status)
  returning id into c;
  update public.competitions set two_person_approval = false where id = c;
  insert into public.competition_events (competition_id, event_code, sex) values (c, '100m', 'women') returning id into ev;
  select id into r from public.event_rounds where competition_event_id = ev and kind = 'final';
  update public.event_rounds set starts_at = at where id = r;
  return r;
end $$;

-- One heat in round r: the athletes enter, run in lanes 1.., get these marks with this wind; approved if asked.
create function pg_temp.race(r uuid, athletes uuid[], marks integer[], wind numeric, approve boolean) returns void language plpgsql as $$
declare ev uuid; c uuid; h uuid; e uuid; lanes jsonb := '[]'; res jsonb := '[]'; i int;
begin
  select ce.id, ce.competition_id into ev, c from public.event_rounds er join public.competition_events ce on ce.id = er.competition_event_id where er.id = r;
  for i in 1 .. array_length(athletes, 1) loop
    select id into e from public.entries where competition_event_id = ev and athlete_id = athletes[i];
    if e is null then
      insert into public.entries (competition_id, competition_event_id, athlete_id) values (c, ev, athletes[i]) returning id into e;
    end if;
    lanes := lanes || jsonb_build_object('entry', e, 'position', i);
    if marks[i] is not null then res := res || jsonb_build_object('entry', e, 'status', 'ok', 'mark', marks[i]); end if;
  end loop;
  perform public.save_start_list(r, 8, jsonb_build_array(lanes));
  select id into h from public.heats where event_round_id = r and number = 1;
  if jsonb_array_length(res) > 0 then perform public.save_heat_results(h, wind, res, null); end if;
  if approve then insert into public.heat_approvals (event_round_id, heat_id) values (r, h); end if;
end $$;

do $$
declare x uuid; r uuid; ev uuid;
begin
  perform pg_temp.act_as('oa');
  insert into public.athletes (organization_id, first_name, last_name, sex)
    values (pg_temp.id('org'), 'Ada', 'Best', 'female') returning id into x; perform pg_temp.put('a1', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Bisi', 'Best', 'female') returning id into x; perform pg_temp.put('a2', x);
  insert into public.athletes (organization_id, first_name, last_name, sex) values (pg_temp.id('org'), 'Chi', 'Best', 'female') returning id into x; perform pg_temp.put('a3', x);
  -- The same person as a1, registered with the other organization through her own account.
  insert into public.athletes (organization_id, first_name, last_name, sex)
    values (pg_temp.id('org2'), 'Ada', 'Best', 'female') returning id into x; perform pg_temp.put('b1', x);
end $$;

-- Accepting her registrations links both registry rows to her account; done here as the table owner.
reset role;
update public.athletes set user_id = (select v from t_ids where k = 'acct') where id in ((select v from t_ids where k = 'a1'), (select v from t_ids where k = 'b1'));

do $$
declare x uuid; r uuid; ev uuid;
begin
  perform pg_temp.act_as('oa');

  -- June 2026, published: a1 11.50 official, a2 11.30 wind-aided (+2.5), a3 11.00 never approved.
  r := pg_temp.meet('org', 'bests-jun-17', '2026-06-06 15:00+01', true);
  perform pg_temp.race(r, array[pg_temp.id('a1'), pg_temp.id('a2')], array[11500, 11300], 2.5, true);
  -- With wind +2.5 a1's 11.50 does not count either; run her again legally in July.
  r := pg_temp.meet('org', 'bests-jul-17', '2026-07-04 15:00+01', true);
  perform pg_temp.race(r, array[pg_temp.id('a1'), pg_temp.id('a3')], array[11500, 11000], 1.0, false);
  -- a3's 11.00 stays provisional; a1's 11.50 in the same heat too, so approve a separate legal run for a1 in August.
  r := pg_temp.meet('org', 'bests-aug-17', '2026-08-01 15:00+01', true);
  perform pg_temp.race(r, array[pg_temp.id('a1')], array[11500], 1.0, true);
  -- September 2026, a draft of the same organization: a1 11.20 official, but drafts do not count.
  r := pg_temp.meet('org', 'bests-sep-17', '2026-09-05 15:00+01', false);
  perform pg_temp.race(r, array[pg_temp.id('a1')], array[11200], 0.5, true);
  -- October 2026, the other organization, published: b1 (same account as a1) 11.40 official.
  r := pg_temp.meet('org2', 'bests-oct-17', '2026-10-03 15:00+01', true);
  perform pg_temp.race(r, array[pg_temp.id('b1')], array[11400], 0.0, true);

  -- March 2027, published: heats at 10:00 (a1 alone, 11.45 official), final at 13:00 with a1, a2, a3.
  r := pg_temp.meet('org', 'bests-mar-17', '2027-03-06 13:00+01', true);
  perform pg_temp.put('fF', r);
  select competition_event_id into ev from public.event_rounds where id = r;
  insert into public.event_rounds (competition_event_id, kind, advance_by_place, starts_at) values (ev, 'heat', 3, '2027-03-06 10:00+01') returning id into x;
  perform pg_temp.put('fH', x);
  perform pg_temp.race(pg_temp.id('fH'), array[pg_temp.id('a1')], array[11450], 0.3, true);
  perform pg_temp.race(r, array[pg_temp.id('a1'), pg_temp.id('a2'), pg_temp.id('a3')], array[null, null, null]::integer[], null, false);

  -- A draft round, for the visibility check.
  perform pg_temp.put('dr', pg_temp.meet('org', 'bests-draft-17', '2027-04-01 15:00+01', false));
end $$;

do $$
declare r record;
begin
  perform pg_temp.act_as('anon');
  select * into r from public.round_bests(pg_temp.id('fF')) limit 1;  -- only a1 has bests (checked below)
  perform pg_temp.ok('PB is the best earlier official legal mark, including another organization''s results of the same account',
    r.pb = 11400, row_to_json(r)::text);
  perform pg_temp.ok('SB counts only this calendar year, including this meet''s own earlier heats', r.sb = 11450, row_to_json(r)::text);
  perform pg_temp.ok('wind-aided, provisional-only and draft-only athletes have no bests',
    (select count(*) from public.round_bests(pg_temp.id('fF'))) = 1);
  select * into r from public.round_bests(pg_temp.id('fH')) limit 1;
  perform pg_temp.ok('the heats only see results from before them: no SB yet in 2027', r.pb = 11400 and r.sb is null, row_to_json(r)::text);
  perform pg_temp.ok('anon sees nothing for a draft round', (select count(*) from public.round_bests(pg_temp.id('dr'))) = 0);
end $$;

reset role;
select pg_temp.ok('anon may call round_bests but not read the tables behind it',
  has_function_privilege('anon', 'public.round_bests(uuid)', 'execute')
  and not has_table_privilege('anon', 'public.current_results', 'select'));

select count(*) filter (where pass) as passed, count(*) as total,
  string_agg(name || ': ' || coalesce(detail, ''), ' | ') filter (where not pass) as failures
from t_results;
rollback;
