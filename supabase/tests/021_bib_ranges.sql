-- allocate_bibs by age group (20270102000000_bib_ranges). Run on dev with execute_sql; it rolls back.
-- Uses the dev Benin Open (616be094…): turns its biggest event into a test age group inside the transaction.
-- Expect passed = total (6).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; g uuid; ev uuid; mgr uuid; in_group int; total int; n int; minb int; outside int;
begin
  insert into public.age_groups(competition_id, name, sort_order) values (comp, 'U17 test', 1) returning id into g;
  select competition_event_id into ev from public.entries where competition_id = comp group by 1 order by count(*) limit 1;
  update public.competition_events set age_group_id = g where id = ev;
  create temp table people on commit drop as
    select e.athlete_id, e.competition_event_id from public.entries e where e.competition_id = comp and e.athlete_id is not null
    union select rm.athlete_id, e.competition_event_id from public.relay_members rm join public.entries e on e.id = rm.entry_id where e.competition_id = comp;
  select count(distinct athlete_id) into in_group from people where competition_event_id = ev;
  select count(distinct athlete_id) into total from people;
  delete from public.bibs where competition_id = comp;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = comp limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.allocate_bibs(comp, 100, 'name', g);
  insert into r values ('group only numbers its athletes', n = in_group and n > 0);
  select min(number) into minb from public.bibs where competition_id = comp;
  insert into r values ('group starts at 100', minb = 100);
  n := public.allocate_bibs(comp, 200, 'club', null);
  insert into r values ('rest numbered from 200', n = total - in_group);
  reset role;
  select count(*) into outside from public.bibs b where competition_id = comp and number between 100 and 199
    and not exists (select 1 from people p where p.competition_event_id = ev and p.athlete_id = b.athlete_id);
  insert into r values ('100s are only the group', outside = 0);
  execute 'set local role authenticated';
  n := public.allocate_bibs(comp, 1, 'name', g);
  insert into r values ('second run adds nobody', n = 0);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.allocate_bibs(comp, 1, 'name', g); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
