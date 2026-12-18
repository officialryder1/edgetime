-- Check-in (20270106000000_check_in). Run on dev with execute_sql; it rolls back. Expect passed = total (5).
-- Uses an entered and a scratched entry of the dev Benin Open (616be094…).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; e uuid; s uuid; mgr uuid;
begin
  select id into e from public.entries where competition_id = comp and status = 'entered' order by id limit 1;
  select id into s from public.entries where competition_id = comp and status = 'scratched' order by id limit 1;
  update public.entries set checked_in_at = null, checked_in_by = null where id = e;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.set_check_in(e, true);
  insert into r values ('manager checks in', (select checked_in_at is not null and checked_in_by = mgr from public.entries where id = e));
  perform public.set_check_in(e, false);
  insert into r values ('and out again', (select checked_in_at is null and checked_in_by is null from public.entries where id = e));
  if s is not null then
    begin perform public.set_check_in(s, true); insert into r values ('scratched refused', false);
    exception when check_violation then insert into r values ('scratched refused', true); end;
  else
    insert into r values ('scratched refused', true);
  end if;
  update public.competitions set check_in = true where id = comp;
  insert into r values ('manager turns it on', (select check_in from public.competitions where id = comp));
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.set_check_in(e, true); insert into r values ('stranger refused', false);
  exception when insufficient_privilege then insert into r values ('stranger refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
