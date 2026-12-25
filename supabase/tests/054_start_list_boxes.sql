-- Typed bests and notes on the start list (20270205000000_start_list_boxes). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (8). Uses the dev Benin Open women's long jump final (b1e4d1c4…).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a';
  e uuid; mgr uuid; n int; known int;
begin
  select entry_id into e from public.heat_assignments where event_round_id = rd order by position limit 1;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = comp limit 1;
  select pb into known from public.round_bests(rd) where entry_id = e;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  update public.entries set initial_pb = 890, initial_sb = 850, start_note = 'Runs in socks' where id = e;
  insert into r values ('a typed PB and SB count', (select pb = 890 and sb = 850 from public.round_bests(rd) where entry_id = e));
  update public.entries set initial_sb = 895 where id = e;
  insert into r values ('a season best can not beat the personal best', (select pb = 895 and sb = 895 from public.round_bests(rd) where entry_id = e));
  update public.entries set initial_pb = 1, initial_sb = null where id = e;
  insert into r values ('a worse typed PB never hides a better known one', (select pb = greatest(known, 1) from public.round_bests(rd) where entry_id = e));
  begin update public.entries set initial_pb = 0 where id = e; insert into r values ('no zero marks', false);
  exception when check_violation then insert into r values ('no zero marks', true); end;
  begin update public.entries set start_note = '' where id = e; insert into r values ('no empty notes', false);
  exception when check_violation then insert into r values ('no empty notes', true); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('a stranger reads no notes', not exists (select 1 from public.entries where id = e));
  update public.entries set initial_pb = 5 where id = e;
  get diagnostics n = row_count;
  insert into r values ('a stranger changes nothing', n = 0);
  reset role;
  insert into r values ('anon cannot read entries', not has_table_privilege('anon', 'public.entries', 'select'));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
