-- copy_competition_setup (20270103000000). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
-- Source: dev Benin Open (616be094…); a throwaway target meet is created inside the transaction.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare src uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; dst uuid; mgr uuid; n int; a int; b int;
begin
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, timezone, country_code)
    select organization_id, 'Copy test 2028', 'copy-test-2028', profile, level, starts_at + interval '365 days', ends_at + interval '365 days', timezone, country_code
    from public.competitions where id = src returning id into dst;
  update public.competition_events set hidden = true where id = (select id from public.competition_events where competition_id = src order by timing_number limit 1);
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = src limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.copy_competition_setup(src, dst);
  reset role;
  select count(*) into a from public.competition_events where competition_id = src;
  insert into r values ('all events copied', n = a and (select count(*) from public.competition_events where competition_id = dst) = a);
  select count(*) into a from public.age_groups where competition_id = src;
  select count(*) into b from public.age_groups where competition_id = dst;
  insert into r values ('age groups copied', a = b);
  select count(*) into a from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id where e.competition_id = src;
  select count(*) into b from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id where e.competition_id = dst;
  insert into r values ('rounds copied, no extra finals', a = b);
  insert into r values ('hidden carried over', (select count(*) from public.competition_events where competition_id = dst and hidden) = 1);
  insert into r values ('times moved by 365 days',
    (select coalesce(bool_and(nr.starts_at = orr.starts_at + interval '365 days'), true)
     from public.event_rounds orr join public.competition_events oe on oe.id = orr.competition_event_id and oe.competition_id = src
     left join public.age_groups og on og.id = oe.age_group_id
     join public.competition_events ne on ne.competition_id = dst and ne.event_code = oe.event_code and ne.sex = oe.sex
       and ne.age_group_id is not distinct from (select id from public.age_groups where competition_id = dst and name = og.name)
     join public.event_rounds nr on nr.competition_event_id = ne.id and nr.kind = orr.kind
     where orr.starts_at is not null));
  insert into r values ('no entries or bibs copied', not exists (select 1 from public.entries where competition_id = dst) and not exists (select 1 from public.bibs where competition_id = dst));
  execute 'set local role authenticated';
  begin perform public.copy_competition_setup(src, dst); insert into r values ('second copy refused', false);
  exception when invalid_parameter_value then insert into r values ('second copy refused', true); end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.copy_competition_setup(src, dst); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
