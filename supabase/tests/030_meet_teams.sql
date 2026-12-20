-- Meet teams (20270111000000_meet_teams). Run on dev with execute_sql; it rolls back. Expect passed = total (13).
-- Uses the dev Benin Open (616be094…): its official women's 4 × 100m final (Lagos Sprint Academy A 1dc84568…,
-- Edo Track Academy d35a1ba1…) and one of its organization's admins as the manager.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; mgr uuid; women uuid; women2 uuid; men uuid; runner uuid; man uuid;
  n int; row record;
begin
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp and ra.role = 'org_admin' limit 1;
  select m.athlete_id into runner from public.relay_members m where m.entry_id = '1dc84568-445c-4719-84a7-c63115e8499a' and m.leg = 1;
  select a.id into man from public.athletes a join public.competitions c on c.organization_id = a.organization_id
    where c.id = comp and a.sex = 'male' limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Lagos State', 'women') returning id into women;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Edo State men', 'men') returning id into men;
  insert into public.competition_teams (competition_id, name, sex) values (comp, 'Edo State women', 'women') returning id into women2;
  insert into r values ('manager makes teams', women is not null and men is not null and women2 is not null);
  insert into public.team_members (competition_id, team_id, athlete_id) values (comp, women, runner);
  insert into r values ('manager adds a member', exists (select 1 from public.team_members where athlete_id = runner));
  begin insert into public.team_members (competition_id, team_id, athlete_id) values (comp, women2, runner); insert into r values ('one team per athlete per meet', false);
  exception when unique_violation then insert into r values ('one team per athlete per meet', true); end;
  begin update public.team_members set team_id = men where athlete_id = runner; insert into r values ('a woman cannot move to a men''s team', false);
  exception when check_violation then insert into r values ('a woman cannot move to a men''s team', true); end;
  begin insert into public.team_members (competition_id, team_id, athlete_id) values (comp, women, man); insert into r values ('a man cannot join a women''s team', false);
  exception when check_violation then insert into r values ('a man cannot join a women''s team', true); end;
  begin update public.competition_teams set sex = 'mixed' where id = women; insert into r values ('a team''s gender is fixed', false);
  exception when insufficient_privilege then insert into r values ('a team''s gender is fixed', true); end;
  -- The other three legs of Lagos Sprint Academy A join Lagos State too.
  insert into public.team_members (competition_id, team_id, athlete_id)
    select comp, women, m.athlete_id from public.relay_members m
    where m.entry_id = '1dc84568-445c-4719-84a7-c63115e8499a' and m.leg between 2 and 4;
  reset role;

  execute 'set local role anon';
  insert into r values ('public sees teams and members', (select count(*) from public.team_members where team_id = women) = 4);
  begin insert into public.competition_teams (competition_id, name, sex) values (comp, 'Fake', 'mixed'); insert into r values ('public cannot make teams', false);
  exception when insufficient_privilege then insert into r values ('public cannot make teams', true); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.competition_teams (competition_id, name, sex) values (comp, 'Fake', 'mixed'); insert into r values ('stranger cannot make teams', false);
  exception when insufficient_privilege then insert into r values ('stranger cannot make teams', true); end;
  delete from public.team_members where team_id = women;
  get diagnostics n = row_count;
  insert into r values ('stranger cannot remove members', n = 0);
  reset role;

  -- Scoring: clubs as before, then teams.
  insert into r values ('by clubs: a mixed-club relay keeps its own name',
    (select team_name from public.competition_scoring(comp) where entry_id = '1dc84568-445c-4719-84a7-c63115e8499a') = 'Lagos Sprint Academy A');
  update public.competitions set score_by = 'teams' where id = comp;
  select club, team_name into row from public.competition_scoring(comp) where entry_id = '1dc84568-445c-4719-84a7-c63115e8499a';
  insert into r values ('by teams: a relay of one team scores for it', row.club = 'Lagos State' and row.team_name is null);
  select club, team_name into row from public.competition_scoring(comp) where entry_id = 'd35a1ba1-3a4e-49b8-a7d8-407770c71b3d';
  insert into r values ('by teams: a relay of no team scores for nobody', row.club is null and row.team_name is null);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
