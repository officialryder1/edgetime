-- Accept all requests (20270127000000_accept_registrations). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (7). Uses the dev Benin Open (616be094…, registration open) and the coach f099e6ee… (also an
-- admin of its organization) with Amaka, Funke, Ngozi, Efe and Chidi. The relay team "Lagos Sprint Academy A" exists.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; coach uuid := 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9';
  amaka uuid := '314d0cd4-83ac-4847-8b8a-16bdba27d0e2'; funke uuid := '0845f595-4e4d-4fe0-8e3c-f459961410b3'; chidi uuid := '40204296-21ed-4541-a282-5e56d313ff3b';
  ngozi uuid := 'b1c2b90a-5fab-41a4-a351-3bda7bb27443'; efe uuid := 'e287548d-5a33-4ba8-8928-fbaad11b0842';
  w400 uuid := '8a98e46e-7796-4ac6-85fb-527cefe1ae54'; m400 uuid := 'c6e332b5-cdbc-48fa-8c99-65fc0a47ca7c'; relay uuid := '243aca6c-93d5-448f-a253-1e58e2981877';
  asked uuid[]; team uuid; late uuid; n integer;
begin
  delete from public.registrations where competition_event_id in (w400, m400);
  delete from public.entries where competition_event_id in (w400, m400);
  insert into public.registrations (competition_id, competition_event_id, user_id, managed_athlete_id)
    values (comp, w400, coach, amaka), (comp, w400, coach, funke), (comp, m400, coach, chidi);
  select array_agg(id) into asked from public.registrations where competition_event_id in (w400, m400);
  insert into public.entries (competition_id, competition_event_id, team_name) values (comp, relay, 'Test taken');
  insert into public.registrations (competition_id, competition_event_id, user_id, team_name, team_members)
    values (comp, relay, coach, 'Test taken', array[amaka, funke, ngozi, efe]) returning id into team;
  insert into public.registrations (competition_id, competition_event_id, user_id, managed_athlete_id)
    values (comp, w400, coach, ngozi) returning id into late;

  -- Someone else signed in sees none of these requests, so nothing happens.
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into r values ('a stranger accepts nothing', public.accept_registrations(asked) = 0);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  n := public.accept_registrations(asked || team);
  insert into r values ('all but the impossible one are accepted', n = 3);
  insert into r values ('each has its entry', (select count(*) = 3 and bool_and(g.status = 'accepted' and g.entry_id is not null) from public.registrations g where g.id = any (asked)));
  insert into r values ('the team whose name is taken still waits', (select status = 'pending' from public.registrations where id = team));
  insert into r values ('a request that was not on the list still waits', (select status = 'pending' from public.registrations where id = late));
  insert into r values ('doing it again changes nothing', public.accept_registrations(asked) = 0);
  reset role;

  insert into r values ('signed-out visitors cannot call it', not has_function_privilege('anon', 'public.accept_registrations(uuid[])', 'execute'));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, coalesce(string_agg(name, '; ') filter (where not ok), 'none') as failed from r;
rollback;
