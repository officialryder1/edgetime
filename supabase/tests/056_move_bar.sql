-- Correcting a bar (20270207000000_move_bar). Run on dev with execute_sql; it rolls back. Expect passed = total (8).
-- Uses the dev Zz Results Meet women's high jump final (0d0d2fad…), bars 1.50 and 1.55, and its first two athletes.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := '0d0d2fad-1dce-40a5-8efd-36a00e36f13c'; h uuid; a uuid; b uuid; mgr uuid;
begin
  select id into h from public.heats where event_round_id = rd;
  select entry_id into a from public.heat_assignments where heat_id = h order by position limit 1;
  select entry_id into b from public.heat_assignments where heat_id = h order by position offset 1 limit 1;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = '8a5f1144-d1c1-48f1-8609-ad6f4ff66bfd' limit 1;
  update public.heats set bar_heights = array[150,155,160] where id = h;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.save_field_attempts(h, a, '[{"height":150,"outcome":"o"},{"height":155,"outcome":"xo"}]', '{"status":"ok","mark":155,"tiebreak":[1,1],"note":"kept"}', '');
  perform public.save_field_attempts(h, b, '[{"height":150,"outcome":"o"},{"height":155,"outcome":"xxx"}]', '{"status":"ok","mark":150,"tiebreak":[0,0]}', '');

  perform public.move_bar(h, 155, 153);
  insert into r values ('the bar moves', (select bar_heights from public.heats where id = h) = array[150,153,160]);
  insert into r values ('attempts move with it', (select array_agg(outcome order by outcome) from public.field_attempts where heat_id = h and height = 153) = array['xo','xxx']
    and not exists (select 1 from public.field_attempts where heat_id = h and height = 155));
  insert into r values ('the result follows, with its note and tie split', exists (select 1 from public.current_results where heat_id = h and entry_id = a and mark = 153 and note = 'kept' and tiebreak = array[1,1]));
  insert into r values ('a result at another bar stays', (select mark from public.current_results where heat_id = h and entry_id = b) = 150);
  begin perform public.move_bar(h, 153, 160); insert into r values ('not onto the next bar', false);
  exception when check_violation then insert into r values ('not onto the next bar', true); end;
  begin perform public.move_bar(h, 153, 149); insert into r values ('not past the bar before', false);
  exception when check_violation then insert into r values ('not past the bar before', true); end;

  perform public.save_heat_results(h, null, (select jsonb_agg(jsonb_build_object('entry', x.entry_id, 'status', 'dns')) from public.heat_assignments x where x.heat_id = h and x.entry_id not in (a, b)), null);
  reset role;
  update public.competitions set two_person_approval = false where id = '8a5f1144-d1c1-48f1-8609-ad6f4ff66bfd';
  execute 'set local role authenticated';
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  begin perform public.move_bar(h, 160, 161); insert into r values ('locked once finished', false);
  exception when check_violation then insert into r values ('locked once finished', true); end;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  begin perform public.move_bar(h, 153, 154); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
