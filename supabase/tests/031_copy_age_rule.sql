-- copy_competition_setup copies the age rule (20270112000000_copy_age_rule). Run on dev with execute_sql; it rolls
-- back. Expect passed = total (5). Source: dev Benin Open (616be094…, 6 Mar 2027); throwaway targets are made here.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare src uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; dst uuid; dst2 uuid; mgr uuid; row record;
begin
  -- Next year's meet two days earlier in the week (as real dates fall): 4 Mar 2028, 363 days later.
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, timezone, country_code)
    select organization_id, 'Age copy test 2028', 'age-copy-test-2028', profile, level, starts_at + interval '363 days', ends_at + interval '363 days', timezone, country_code
    from public.competitions where id = src returning id into dst;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at, timezone, country_code)
    select organization_id, 'Age copy test 2027b', 'age-copy-test-2027b', profile, level, starts_at + interval '30 days', ends_at + interval '30 days', timezone, country_code
    from public.competitions where id = src returning id into dst2;
  update public.competitions set age_counted = 'date', age_date = '2027-01-01', score_by = 'teams' where id = src;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = src limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.copy_competition_setup(src, dst);
  perform public.copy_competition_setup(src, dst2);
  reset role;

  select age_counted, age_date, score_by into row from public.competitions where id = dst;
  insert into r values ('rule copied', row.age_counted = 'date');
  insert into r values ('own date moves by whole years, not days', row.age_date = '2028-01-01');
  insert into r values ('score_by not copied', row.score_by = 'clubs');
  insert into r values ('same year keeps the date', (select age_date from public.competitions where id = dst2) = '2027-01-01');

  -- A rule without a date copies without one.
  delete from public.competition_events where competition_id = dst;
  delete from public.age_groups where competition_id = dst;
  update public.competitions set age_counted = 'first_day', age_date = null where id = src;
  execute 'set local role authenticated';
  perform public.copy_competition_setup(src, dst);
  reset role;
  insert into r values ('first day rule copied with no date',
    (select age_counted = 'first_day' and age_date is null from public.competitions where id = dst));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
