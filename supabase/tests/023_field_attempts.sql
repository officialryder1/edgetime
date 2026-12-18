-- Field attempts (20270104000000_field_attempts). Run on dev with execute_sql; it rolls back. Expect passed = total (7).
-- Uses the dev Benin Open women's long jump final (b1e4d1c4…) and its first athlete on the start list.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; h uuid; e uuid; mgr uuid; n int;
begin
  select heat_id, entry_id into h, e from public.heat_assignments where event_round_id = rd order by position limit 1;
  delete from public.field_attempts where heat_id = h and entry_id = e;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = '616be094-533c-43fc-88b7-daa192e1f66a' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.save_field_attempts(h, e,
    '[{"attempt_no":1,"outcome":"mark","mark":650,"wind":1.0},{"attempt_no":2,"outcome":"foul"},{"attempt_no":3,"outcome":"mark","mark":640,"wind":0.2}]',
    '{"status":"ok","mark":650,"wind":1.0,"tiebreak":[640]}', '');
  insert into r values ('saves attempts and result', n = 2 and (select count(*) from public.field_attempts where heat_id = h and entry_id = e) = 3);
  insert into r values ('result carries tiebreak', (select tiebreak from public.current_results where heat_id = h and entry_id = e) = array[640]);
  insert into r values ('same attempts again change nothing', public.save_field_attempts(h, e,
    '[{"attempt_no":1,"outcome":"mark","mark":650,"wind":1.0},{"attempt_no":2,"outcome":"foul"},{"attempt_no":3,"outcome":"mark","mark":640,"wind":0.2}]',
    '{"status":"ok","mark":650,"wind":1.0,"tiebreak":[640]}', '') = 0);
  begin perform public.save_field_attempts(h, e, '[{"height":150,"outcome":"oxo"}]', null, ''); insert into r values ('bad cell refused', false);
  exception when check_violation then insert into r values ('bad cell refused', true); end;
  reset role;
  execute 'set local role anon';
  insert into r values ('public sees the series', (select count(*) from public.public_field_attempts(rd) where entry_id = e) = 3);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.save_field_attempts(h, e, '[]', null, ''); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  insert into r values ('stranger cannot read attempts', (select count(*) from public.field_attempts where heat_id = h) = 0);
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
