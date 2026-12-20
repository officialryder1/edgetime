-- Meet page extras (20270109000000_meet_page_extras). Run on dev with execute_sql; it rolls back. Expect passed = total (9).
-- Uses the dev Benin Open (616be094…) and one of its organization's admins as the manager.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; mgr uuid; post uuid; n int;
begin
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp and ra.role = 'org_admin' limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.competition_posts (competition_id, title, body) values (comp, 'Timetable change', 'The 100m final moves to 15:30.') returning id into post;
  insert into r values ('manager posts', post is not null);
  update public.competition_posts set title = 'Timetable changed' where id = post;
  insert into r values ('manager edits', (select title = 'Timetable changed' from public.competition_posts where id = post));
  update public.competitions set sponsor_logo_path = comp || '/logo.png' where id = comp;
  insert into r values ('manager sets the sponsor logo', (select sponsor_logo_path is not null from public.competitions where id = comp));
  reset role;

  execute 'set local role anon';
  insert into r values ('public reads a published meet''s news', exists (select 1 from public.competition_posts where id = post));
  begin insert into public.competition_posts (competition_id, title, body) values (comp, 'x', 'y'); insert into r values ('public cannot post', false);
  exception when insufficient_privilege then insert into r values ('public cannot post', true); end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.competition_posts (competition_id, title, body) values (comp, 'Fake', 'Not mine'); insert into r values ('stranger cannot post', false);
  exception when insufficient_privilege then insert into r values ('stranger cannot post', true); end;
  update public.competition_posts set body = 'Hacked' where id = post;
  get diagnostics n = row_count;
  insert into r values ('stranger cannot edit', n = 0);
  reset role;

  update public.competitions set status = 'draft' where id = comp;
  execute 'set local role anon';
  insert into r values ('a draft''s news stays hidden', not exists (select 1 from public.competition_posts where id = post));
  reset role;
  update public.competitions set status = 'published' where id = comp;

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  delete from public.competition_posts where id = post;
  insert into r values ('manager removes', not exists (select 1 from public.competition_posts where id = post));
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where ok is not true) failed from r;
rollback;
