-- Registering an athlete without an event (20270313000000_register_athlete). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (8). Uses the dev Benin Open and the organizer f099e6ee…. Rerun 041 and 085 too: create_entrant calls it.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; boss uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  org uuid; a uuid; outsider uuid := gen_random_uuid();
begin
  select c.organization_id into org from public.competitions c where c.id = comp;
  insert into auth.users (id, email, aud, role) values (outsider, 'zz-outsider@example.test', 'authenticated', 'authenticated');
  insert into public.managed_athletes (manager_id, first_name, last_name, sex, date_of_birth) values (boss, 'Zzben', 'Quill', 'male', '2003-01-01');

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  a := public.register_athlete(comp, ' Zzada ', 'Newman', 'male', '2003-05-06', 'NG', 'Zz Brand New School');
  insert into r values ('puts the athlete on the organization''s list', (select x.organization_id = org and x.first_name = 'Zzada' and x.created_by = boss from public.athletes x where x.id = a));
  insert into r values ('with their club', (select c.name = 'Zz Brand New School' from public.athletes x join public.clubs c on c.id = x.club_id where x.id = a));
  insert into r values ('and enters them in nothing', not exists (select 1 from public.entries e where e.athlete_id = a));
  begin perform public.register_athlete(comp, 'zzada', 'NEWMAN', 'male', '2003-05-06'); insert into r values ('refuses the same person twice', false);
  exception when check_violation then insert into r values ('refuses the same person twice', sqlerrm = 'already_on_your_list'); end;
  begin perform public.register_athlete(comp, 'Zzben', 'Quill', 'male', '2003-01-01'); insert into r values ('or someone already on EdgeTime', false);
  exception when check_violation then insert into r values ('or someone already on EdgeTime', sqlerrm = 'already_on_edgetime'); end;
  begin perform public.register_athlete(comp, 'Zzno', 'Birthday', 'male', null); insert into r values ('needs a date of birth', false);
  exception when check_violation then insert into r values ('needs a date of birth', sqlerrm = 'date_of_birth_required'); end;

  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role','authenticated')::text, true);
  begin perform public.register_athlete(comp, 'Zzout', 'Sider', 'male', '2003-05-06'); insert into r values ('outsiders cannot', false);
  exception when insufficient_privilege then insert into r values ('outsiders cannot', true); end;
  begin perform public.create_entrant(gen_random_uuid(), 'Zzout', 'Sider', 'male', '2003-05-06'); insert into r values ('an unknown event is refused', false);
  exception when insufficient_privilege then insert into r values ('an unknown event is refused', true); end;
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
