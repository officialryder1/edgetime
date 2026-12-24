-- Registration switch, street address and search names (20270128000000). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (9). Uses the dev Benin Open (616be094…, registration open) and the coach f099e6ee…, who also
-- manages it, with Amaka (woman).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  amaka uuid := '314d0cd4-83ac-4847-8b8a-16bdba27d0e2'; w100 uuid := '7be9b41f-d5c0-41e5-a1a0-9e5dbc597889'; w400 uuid := '8a98e46e-7796-4ac6-85fb-527cefe1ae54';
  req uuid; n integer;
begin
  delete from public.registrations where user_id = coach and competition_id = comp and managed_athlete_id = amaka;
  insert into r values ('registration is on unless switched off', (select registration_open from public.competitions where id = comp));
  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';

  insert into r values ('while on, a request goes through', public.register_for_events(comp, array[w100], amaka) = 1);
  update public.competitions set registration_open = false, street_address = '1 Test Road', postal_code = '300001', search_names = E'BOC 2027\nBenin meet' where id = comp;
  get diagnostics n = row_count;
  insert into r values ('a manager saves all four', n = 1);

  begin perform public.register_for_events(comp, array[w400], amaka); insert into r values ('while off, one athlete is refused', false);
  exception when check_violation then insert into r values ('while off, one athlete is refused', sqlerrm = 'registration_closed'); end;
  begin perform public.register_squad(comp, array[amaka], array[w400]); insert into r values ('while off, a whole team is refused', false);
  exception when check_violation then insert into r values ('while off, a whole team is refused', sqlerrm = 'registration_closed'); end;

  select id into req from public.registrations where managed_athlete_id = amaka and competition_event_id = w100;
  perform public.accept_registrations(array[req]);
  insert into r values ('requests already sent can still be accepted', (select status = 'accepted' from public.registrations where id = req));

  begin update public.competitions set street_address = '' where id = comp; insert into r values ('an empty address is not stored', false);
  exception when check_violation then insert into r values ('an empty address is not stored', true); end;
  reset role;

  execute 'set local role anon';
  insert into r values ('visitors find the meet by its other name', exists (select 1 from public.competitions where id = comp and search_names ilike '%boc 2027%'));
  reset role;
  insert into r values ('visitors cannot switch it', not has_column_privilege('anon', 'public.competitions', 'registration_open', 'update'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where not ok), 'none') as failed from r;
rollback;
