-- Events of the other sports (20270322000000_other_sports_events). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (7). Uses the dev organization c0ad62fb… and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare org uuid := 'c0ad62fb-6733-45fb-8788-fad556dff652'; m uuid; ev uuid; n integer;
begin
  insert into r values ('125 events over seven sports', (select count(*) = 125 and count(distinct sport) = 7 from public.event_definitions where sport <> 'track_and_field'));
  insert into r values ('every one has a heading', not exists (select 1 from public.event_definitions where (sport = 'track_and_field') <> (discipline is null)));
  insert into r values ('horses and dogs race mixed only', not exists (select 1 from public.event_definitions where (sport in ('horse_racing', 'greyhound_racing')) <> (only_sex is not distinct from 'mixed' and sport <> 'track_and_field')));
  perform set_config('request.jwt.claims', json_build_object('sub', 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('an organizer reads sport and heading', (select discipline = 'Freestyle' and sport = 'swimming' from public.event_definitions where code = 'SwFree50'));
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Swim Meet', 'zz-swim-meet-092', 'swimming', 'state', now() + interval '300 days', now() + interval '301 days') returning id into m;
  insert into public.competition_events (competition_id, event_code, sex) values (m, 'SwFree50', 'women'), (m, 'SwMedR100', 'mixed');
  insert into r values ('its events get a final', (select count(*) = 2 from public.event_rounds x join public.competition_events e on e.id = x.competition_event_id where e.competition_id = m and x.kind = 'final'));
  begin insert into public.competition_events (competition_id, event_code, sex) values (m, 'Ho1600', 'men'); insert into r values ('no horse race for men', false);
  exception when check_violation then insert into r values ('no horse race for men', sqlerrm = 'wrong_sex_for_event'); end;
  begin update public.event_definitions set sport = 'rowing' where code = 'SwFree50'; get diagnostics n = row_count; insert into r values ('organizers cannot change the list', n = 0);
  exception when insufficient_privilege then insert into r values ('organizers cannot change the list', true); end;
  reset role;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where ok is not true), 'none') as failed from r;
rollback;
