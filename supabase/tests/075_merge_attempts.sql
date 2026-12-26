-- Attempts saved by two officials (20270302000000_merge_attempts). Run on dev with execute_sql; it rolls back. Expect passed = total (6).
-- Uses the dev Benin Open women's long jump final (b1e4d1c4…) and its first athlete on the start list.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare
  rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; h uuid; e uuid; mgr uuid; ten jsonb;
  one jsonb := '[{"attempt_no":1,"height":null,"outcome":"mark","mark":600,"wind":1}]';
  two jsonb := '[{"attempt_no":1,"height":null,"outcome":"mark","mark":600,"wind":1.0},{"attempt_no":2,"height":null,"outcome":"mark","mark":650,"wind":null}]';
begin
  select heat_id, entry_id into h, e from public.heat_assignments where event_round_id = rd order by position limit 1;
  delete from public.field_attempts where heat_id = h and entry_id = e;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = '616be094-533c-43fc-88b7-daa192e1f66a' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.save_field_attempts(h, e, one, '{"status":"ok","mark":600}', '', '[]');
  perform public.save_field_attempts(h, e, two, '{"status":"ok","mark":650,"tiebreak":[600]}', '', one);
  insert into r values ('saves on top of what was read', (select count(*) from public.field_attempts where heat_id = h and entry_id = e) = 2);
  begin perform public.save_field_attempts(h, e, '[{"attempt_no":3,"outcome":"mark","mark":610}]', '{"status":"ok","mark":610}', '', one);
    insert into r values ('an old page is refused', false);
  exception when object_not_in_prerequisite_state then insert into r values ('an old page is refused', sqlerrm = 'attempts_changed'); end;
  insert into r values ('nothing was lost', (select mark from public.current_results where heat_id = h and entry_id = e) = 650
    and (select count(*) from public.field_attempts where heat_id = h and entry_id = e) = 2);
  select jsonb_agg(jsonb_build_object('attempt_no', n, 'outcome', 'mark', 'mark', 600 + n)) into ten from generate_series(1, 10) n;
  perform public.save_field_attempts(h, e, ten, '{"status":"ok","mark":610,"tiebreak":[609,608,607,606,605,604,603,602,601]}', '', two);
  insert into r values ('ten valid marks', (select cardinality(tiebreak) from public.current_results where heat_id = h and entry_id = e) = 9);
  perform public.save_field_attempts(h, e, one, '{"status":"ok","mark":600}', '');
  insert into r values ('the call without p_expected still works', (select count(*) from public.field_attempts where heat_id = h and entry_id = e) = 1);
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  begin perform public.save_field_attempts(h, e, '[]', null, '', one); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
