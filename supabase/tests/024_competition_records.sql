-- competition_records (20270105000000). Run on dev with execute_sql; it rolls back. Expect passed = total (6).
-- Uses the dev Benin Open (616be094…, published) and its women's long jump event.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; ev uuid; mgr uuid;
begin
  select competition_event_id into ev from public.event_rounds where id = 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7';
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competition_records (competition_id, competition_event_id, kind, mark, holder, year) values (comp, ev, 'MR', 640, 'Test Holder', 2025);
  insert into r values ('manager adds a record', (select count(*) from public.competition_records where competition_event_id = ev) = 1);
  begin insert into public.competition_records (competition_id, competition_event_id, kind, mark) values (comp, ev, 'MR', 650); insert into r values ('one record per kind', false);
  exception when unique_violation then insert into r values ('one record per kind', true); end;
  begin insert into public.competition_records (competition_id, competition_event_id, kind, mark) values (comp, ev, 'XR', 650); insert into r values ('unknown kind refused', false);
  exception when check_violation then insert into r values ('unknown kind refused', true); end;
  update public.competition_records set mark = 645 where competition_event_id = ev;
  insert into r values ('manager edits', (select mark from public.competition_records where competition_event_id = ev) = 645);
  reset role;
  execute 'set local role anon';
  insert into r values ('public reads it', (select count(*) from public.competition_records where competition_event_id = ev) = 1);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.competition_records (competition_id, competition_event_id, kind, mark) values (comp, ev, 'NR', 700); insert into r values ('stranger cannot add', false);
  exception when insufficient_privilege then insert into r values ('stranger cannot add', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
