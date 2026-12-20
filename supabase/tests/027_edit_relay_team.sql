-- Edit a waiting relay team (20270108000000_edit_relay_team). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (6). Uses the dev coach's team request "Lagos Sprint Academy A", set back to pending here.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare req uuid; coach uuid; members uuid[]; fresh uuid;
begin
  select id, user_id, team_members into req, coach, members from public.registrations where team_name = 'Lagos Sprint Academy A' limit 1;
  update public.registrations set status = 'pending', entry_id = null where id = req;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  -- New name, legs 1 and 2 swapped, reserves dropped.
  fresh := public.edit_relay_team(req, 'Lagos Sprint Academy B', array[members[2], members[1], members[3], members[4]]);
  insert into r values ('coach changes name and order', (select team_name = 'Lagos Sprint Academy B' and team_members = array[members[2], members[1], members[3], members[4]] and status = 'pending' from public.registrations where id = fresh));
  insert into r values ('old request replaced', not exists (select 1 from public.registrations where id = req));
  begin
    perform public.edit_relay_team(fresh, 'Too few', array[members[1], members[2], members[3]]);
    insert into r values ('bad team refused, request kept', false);
  exception when check_violation then
    insert into r values ('bad team refused, request kept', (select team_name = 'Lagos Sprint Academy B' from public.registrations where id = fresh));
  end;
  reset role;

  update public.registrations set status = 'declined' where id = fresh;
  execute 'set local role authenticated';
  begin perform public.edit_relay_team(fresh, 'X', members); insert into r values ('decided request refused', false);
  exception when check_violation then insert into r values ('decided request refused', true); end;
  reset role;
  update public.registrations set status = 'pending' where id = fresh;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.edit_relay_team(fresh, 'Mine now', members); insert into r values ('stranger refused', false);
  exception when check_violation then null; end;
  reset role;
  -- Checked as the test owner: a stranger cannot see the request at all.
  insert into r values ('stranger refused', (select team_name = 'Lagos Sprint Academy B' from public.registrations where id = fresh));

  execute 'set local role anon';
  begin perform public.edit_relay_team(fresh, 'X', members); insert into r values ('anon refused', false);
  exception when insufficient_privilege then insert into r values ('anon refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
