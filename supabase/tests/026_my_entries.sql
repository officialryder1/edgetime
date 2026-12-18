-- My entries (20270107000000_my_entries). Run on dev with execute_sql; it rolls back. Expect passed = total (6).
-- Links one entry's registry athlete to a fresh account inside the transaction, and uses an existing coach's athlete.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare e record; u uuid := gen_random_uuid(); coach uuid; managed int; own int;
begin
  select en.id, en.athlete_id, en.competition_event_id into e
    from public.entries en join public.competitions c on c.id = en.competition_id
    join public.athletes a on a.id = en.athlete_id
    where c.status <> 'draft' and a.user_id is null and a.managed_athlete_id is null limit 1;
  insert into auth.users (id, instance_id, aud, role, email) values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u || '@example.test');
  update public.athletes set user_id = u where id = e.athlete_id;
  select count(*) into own from public.entries en where en.athlete_id = e.athlete_id and private.can_view_event(en.competition_event_id);
  select m.manager_id, count(*) into coach, managed from public.entries en join public.athletes a on a.id = en.athlete_id
    join public.managed_athletes m on m.id = a.managed_athlete_id
    where private.can_view_event(en.competition_event_id) group by m.manager_id limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('athlete sees the entry made for them', exists (select 1 from public.my_entries() where entry_id = e.id));
  insert into r values ('and nobody else''s', (select count(*) from public.my_entries()) = own);
  reset role;

  update public.competition_events set hidden = true where id = e.competition_event_id;
  execute 'set local role authenticated';
  insert into r values ('hidden event left out', not exists (select 1 from public.my_entries() where entry_id = e.id));
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('coach sees their athletes', coach is null or (select count(*) from public.my_entries() where managed_athlete_id is not null) >= managed);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('stranger sees nothing', not exists (select 1 from public.my_entries()));
  reset role;

  execute 'set local role anon';
  begin perform public.my_entries(); insert into r values ('anon refused', false);
  exception when insufficient_privilege then insert into r values ('anon refused', true); end;
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
