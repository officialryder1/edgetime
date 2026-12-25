-- By-hand advancement and reaction times (20270204000000_result_extras). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (8). Uses the dev Benin Open women's long jump final (b1e4d1c4…).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare rd uuid := 'b1e4d1c4-6cec-471b-bb6d-81c7aaeff1f7'; comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a';
  h uuid; e uuid; other uuid; mgr uuid;
begin
  select heat_id, entry_id into h, e from public.heat_assignments where event_round_id = rd order by position limit 1;
  select entry_id into other from public.heat_assignments where event_round_id <> rd limit 1;
  update public.heat_approvals set revoke_reason = 'test' where heat_id = h and revoked_at is null;
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id where c.id = comp limit 1;
  update public.competitions set two_person_approval = false where id = comp;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.result_extras (event_round_id, heat_id, entry_id, advance) values (rd, h, e, 'Q')
    on conflict (heat_id, entry_id) do update set event_round_id = excluded.event_round_id, heat_id = excluded.heat_id, entry_id = excluded.entry_id, advance = excluded.advance;
  insert into public.result_extras (event_round_id, heat_id, entry_id, reaction) values (rd, h, e, 145)
    on conflict (heat_id, entry_id) do update set reaction = excluded.reaction;
  insert into r values ('one box does not wipe the other', (select advance = 'Q' and reaction = 145 from public.result_extras where heat_id = h and entry_id = e));
  begin insert into public.result_extras (event_round_id, heat_id, entry_id, advance) values (rd, h, other, 'Q'); insert into r values ('only athletes on the start list', false);
  exception when check_violation then insert into r values ('only athletes on the start list', true); end;
  begin update public.result_extras set advance = 'yes' where heat_id = h; insert into r values ('only Q, q or -', false);
  exception when check_violation then insert into r values ('only Q, q or -', true); end;
  perform public.save_heat_results(h, null, (select jsonb_agg(jsonb_build_object('entry', entry_id, 'status', 'dns')) from public.heat_assignments where heat_id = h), null);
  insert into public.heat_approvals (event_round_id, heat_id) values (rd, h);
  begin update public.result_extras set advance = '-' where heat_id = h; insert into r values ('locked once finished', false);
  exception when check_violation then insert into r values ('locked once finished', true); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('a stranger sees none', not exists (select 1 from public.result_extras));
  begin insert into public.result_extras (event_round_id, heat_id, entry_id, advance) select rd, h, a.entry_id, 'Q' from (select e as entry_id) a; insert into r values ('a stranger adds none', false);
  exception when insufficient_privilege or check_violation then insert into r values ('a stranger adds none', true); end;
  reset role;
  execute 'set local role anon';
  insert into r values ('the public board carries both', (select advance = 'Q' and reaction = 145 from public.public_round_heats(rd) where entry_id = e));
  reset role;
  insert into r values ('anon cannot read the table', not has_table_privilege('anon', 'public.result_extras', 'select'));
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
