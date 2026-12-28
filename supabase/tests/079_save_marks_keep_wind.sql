-- Saving results leaves the wind alone (20270306000000). Run on dev with execute_sql; it rolls back. Expect passed = total (7).
-- Uses the dev Benin Open women's 100m heat 2 (53c4008b…), not official.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare h uuid := '53c4008b-5d00-455b-99fb-3d3d3080153d'; e uuid; mgr uuid; n int; code text;
begin
  select entry_id into e from public.heat_assignments where heat_id = h order by position limit 1;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = '616be094-533c-43fc-88b7-daa192e1f66a' and ra.role = 'org_admin' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  perform public.save_heat_results(h, 1.7, '[]', null);
  n := public.save_heat_marks(h, jsonb_build_array(jsonb_build_object('entry', e, 'status', 'ok', 'mark', 12345)), null);
  insert into r values ('the result is saved, as one change', n = 1 and (select mark = 12345 from public.current_results where heat_id = h and entry_id = e));
  insert into r values ('the new wind stays', (select wind = 1.7 from public.heats where id = h));
  perform public.save_heat_results(h, null, '[]', null);
  perform public.save_heat_marks(h, jsonb_build_array(jsonb_build_object('entry', e, 'status', 'dns')), null);
  insert into r values ('no wind stays no wind', (select wind is null from public.heats where id = h));
  insert into r values ('the same again changes nothing', public.save_heat_marks(h, jsonb_build_array(jsonb_build_object('entry', e, 'status', 'dns')), null) = 0);

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin perform public.save_heat_marks(h, '[]', null); code := null; exception when insufficient_privilege then code := sqlerrm; end;
  insert into r values ('a stranger is refused', code is not distinct from 'not_allowed');
  begin perform public.save_heat_marks(gen_random_uuid(), '[]', null); code := null; exception when insufficient_privilege then code := sqlerrm; end;
  insert into r values ('so is a heat that is not there', code is not distinct from 'not_allowed');
  perform set_config('role', 'anon', true);
  begin perform public.save_heat_marks(h, '[]', null); code := null; exception when insufficient_privilege then code := 'refused'; end;
  insert into r values ('and a signed-out visitor', code is not distinct from 'refused');
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
