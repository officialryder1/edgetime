-- Erasing a result (20270203000000_clear_results). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (9). Uses the dev Benin Open women's long jump final (b1e4d1c4…).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a';
  h uuid; e uuid; mgr uuid; n int; before int; jump text := '[{"attempt_no":1,"outcome":"mark","mark":650,"wind":1.0}]';
begin
  select heat_id, entry_id into h, e from public.heat_assignments where event_round_id = rd order by position limit 1;
  update public.heat_approvals set revoke_reason = 'test' where heat_id = h and revoked_at is null;
  delete from public.field_attempts where heat_id = h and entry_id = e;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = comp limit 1;
  update public.competitions set two_person_approval = false where id = comp;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';

  perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', e, 'status', 'ok', 'mark', 640)), null);
  select count(*) into before from public.result_revisions where heat_id = h and entry_id = e;
  n := public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', e, 'status', null)), null);
  insert into r values ('clearing removes the current result', n = 1 and not exists (select 1 from public.current_results where heat_id = h and entry_id = e));
  insert into r values ('the history keeps every version', (select count(*) from public.result_revisions where heat_id = h and entry_id = e) = before + 1);
  insert into r values ('clearing twice changes nothing', public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', e, 'status', null)), null) = 0);
  begin perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', e, 'mark', 640)), null); insert into r values ('a missing status is refused', false);
  exception when invalid_parameter_value then insert into r values ('a missing status is refused', true); end;
  begin insert into public.heat_approvals (event_round_id, heat_id) values (rd, h); insert into r values ('a cleared result blocks finishing', false);
  exception when check_violation then insert into r values ('a cleared result blocks finishing', true); end;
  n := public.save_field_attempts(h, e, jump::jsonb, '{"status":"ok","mark":650,"wind":1.0}', '');
  insert into r values ('a new result can follow', n = 2 and (select mark from public.current_results where heat_id = h and entry_id = e) = 650);
  perform public.save_field_attempts(h, e, '[]', null, '');
  insert into r values ('emptying the attempts clears the result', not exists (select 1 from public.current_results where heat_id = h and entry_id = e));

  perform public.save_heat_results(h, null, (select jsonb_agg(jsonb_build_object('entry', entry_id, 'status', 'dns')) from public.heat_assignments where heat_id = h), null);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  begin perform public.save_heat_results(h, null, jsonb_build_array(jsonb_build_object('entry', e, 'status', null)), null); insert into r values ('a finished heat needs a reason', false);
  exception when check_violation then insert into r values ('a finished heat needs a reason', true); end;
  reset role;
  execute 'set local role anon';
  insert into r values ('the public still reads progress', (select official >= 1 from public.public_round_progress(comp) where event_round_id = rd));
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where not ok) failed from r;
rollback;
