-- Age date per meet (20270110000000_age_date). Run on dev with execute_sql; it rolls back. Expect passed = total (11).
-- Uses the dev Benin Open (616be094…, starts 6 March 2027, Africa/Lagos) with a temporary U18 (17 or younger) event.
begin;
create temp table r(name text, ok boolean) on commit drop;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; grp uuid; ev uuid;
  p text;
begin
  insert into public.age_groups (competition_id, name, max_age, sort_order) values (comp, 'Test U18', 17, 99) returning id into grp;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id, timing_number)
    select comp, (select event_code from public.competition_events where competition_id = comp and event_code = '100m' limit 1), 'women', grp,
           (select coalesce(max(timing_number), 0) + 1 from public.competition_events where competition_id = comp)
    returning id into ev;

  -- 31 December (default): age on 31 Dec 2027.
  insert into r values ('year_end: 17 on 31 Dec fits', private.entry_problem(ev, 'female', '2010-06-01') is null);
  insert into r values ('year_end: 18 on 31 Dec refused', private.entry_problem(ev, 'female', '2009-12-31') = 'outside_age_group');

  -- First day: age on 6 March 2027.
  update public.competitions set age_counted = 'first_day' where id = comp;
  insert into r values ('first_day: still 17 on the day fits', private.entry_problem(ev, 'female', '2009-06-01') is null);
  insert into r values ('first_day: 18th birthday on the day refused', private.entry_problem(ev, 'female', '2009-03-06') = 'outside_age_group');

  -- Own date: age on 1 January 2027.
  update public.competitions set age_counted = 'date', age_date = '2027-01-01' where id = comp;
  insert into r values ('date: 17 on the cut-off fits', private.entry_problem(ev, 'female', '2009-01-02') is null);
  insert into r values ('date: 18 on the cut-off refused', private.entry_problem(ev, 'female', '2009-01-01') = 'outside_age_group');

  insert into r values ('no date of birth still refused', private.entry_problem(ev, 'female', null) = 'date_of_birth_required');
  insert into r values ('wrong sex still refused', private.entry_problem(ev, 'male', '2010-06-01') = 'wrong_sex_for_event');

  begin update public.competitions set age_counted = 'date', age_date = null where id = comp; insert into r values ('own date needs a date', false);
  exception when check_violation then insert into r values ('own date needs a date', true); end;
  begin update public.competitions set age_counted = 'year_end', age_date = '2027-01-01' where id = comp; insert into r values ('no stray date', false);
  exception when check_violation then insert into r values ('no stray date', true); end;

  -- The entries trigger uses the same rule.
  update public.competitions set age_counted = 'year_end', age_date = null where id = comp;
  begin
    insert into public.entries (competition_id, competition_event_id, athlete_id)
      select comp, ev, a.id from public.athletes a
      where a.organization_id = (select organization_id from public.competitions where id = comp) and a.sex = 'female'
        and a.date_of_birth < '2009-01-01' limit 1;
    insert into r values ('entries trigger refuses an athlete over 17', false);
  exception when check_violation then insert into r values ('entries trigger refuses an athlete over 17', true); end;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
