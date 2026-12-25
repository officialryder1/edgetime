-- Ten attempts and retired (20270206000000_ten_attempts). Run on dev with execute_sql; it rolls back. Expect passed = total (5).
-- Uses the dev Benin Open women's long jump final (b1e4d1c4…) and its first athlete on the start list.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; h uuid; e uuid; mgr uuid;
begin
  select heat_id, entry_id into h, e from public.heat_assignments where event_round_id = rd order by position limit 1;
  delete from public.field_attempts where heat_id = h and entry_id = e;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = '616be094-533c-43fc-88b7-daa192e1f66a' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.save_field_attempts(h, e, '[{"attempt_no":1,"outcome":"mark","mark":650,"wind":1.0},{"attempt_no":10,"outcome":"retired"}]', '{"status":"ok","mark":650,"wind":1.0}', '');
  insert into r values ('ten attempts and retired are kept', (select array_agg(outcome order by attempt_no) from public.field_attempts where heat_id = h and entry_id = e) = array['mark','retired']);
  begin perform public.save_field_attempts(h, e, '[{"attempt_no":11,"outcome":"foul"}]', null, ''); insert into r values ('no eleventh', false);
  exception when check_violation then insert into r values ('no eleventh', true); end;
  begin perform public.save_field_attempts(h, e, '[{"attempt_no":2,"outcome":"retired","mark":600}]', null, ''); insert into r values ('retired has no mark', false);
  exception when check_violation then insert into r values ('retired has no mark', true); end;
  perform public.save_field_attempts(h, e, '[{"height":150,"outcome":"o"},{"height":155,"outcome":"xxr"}]', null, '');
  insert into r values ('retired after failures at a bar', (select count(*) from public.field_attempts where heat_id = h and entry_id = e) = 2);
  begin perform public.save_field_attempts(h, e, '[{"height":150,"outcome":"ro"}]', null, ''); insert into r values ('nothing after r at a bar', false);
  exception when check_violation then insert into r values ('nothing after r at a bar', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
