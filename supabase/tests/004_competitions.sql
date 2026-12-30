-- Tests for migration 20261215000000_competitions. DEV ONLY; rolls back.
-- Every row of the final result must say pass = true.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select, update on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000000d1'),  -- org admin
  ('co',  '00000000-0000-4000-8000-0000000000d2'),  -- coach in the org
  ('out', '00000000-0000-4000-8000-0000000000d3'),  -- outsider, later meet manager
  ('org', '00000000-0000-4000-8000-0000000000df'),
  ('c1',  '00000000-0000-4000-8000-0000000000e1'),
  ('c2',  '00000000-0000-4000-8000-0000000000e2');

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test.edgetime.invalid', now(), jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k in ('oa', 'co', 'out');

insert into public.organizations (id, name, slug, kind, created_by)
values ((select v from t_ids where k = 'org'), 'Comp Test Club', 'comp-test-club', 'club', (select v from t_ids where k = 'oa'));
insert into public.role_assignments (user_id, role, organization_id)
values ((select v from t_ids where k = 'co'), 'coach', (select v from t_ids where k = 'org'));

create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;

create function pg_temp.ok(name text, pass boolean, detail text default null) returns void language sql as $$
  insert into t_results (name, pass, detail) values (name, coalesce(pass, false), detail);
$$;

create function pg_temp.id(k text) returns uuid language sql as $$ select v from t_ids where k = $1 $$;

do $$
declare n int; err text; cid uuid;
begin
  -- org admin creates two drafts (unverified organization is fine for drafts)
  perform pg_temp.act_as('oa');
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Test Open 2027', 'test-open-2027', 'track_and_field', 'club', '2027-03-01 09:00+01', '2027-03-01 18:00+01')
  returning id into cid;
  update t_ids set v = cid where k = 'c1';
  perform pg_temp.ok('create with RETURNING works', cid is not null);

  err := null;
  begin
    insert into public.competitions (id, organization_id, name, slug, profile, level, starts_at, ends_at)
    values (gen_random_uuid(), pg_temp.id('org'), 'Chosen id', 'chosen-id', 'road_race', 'club', now(), now());
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('client cannot choose the id', err = '42501', err);

  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
  values (pg_temp.id('org'), 'Test Road 10k', 'test-road-10k', 'road_race', 'state', '2027-04-01 07:00+01', '2027-04-01 12:00+01');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('org admin creates drafts and sees them', n = 2, n::text);

  err := null;
  begin
    insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (pg_temp.id('org'), 'Backwards', 'backwards', 'road_race', 'club', '2027-05-02 07:00+01', '2027-05-01 07:00+01');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('end before start is refused', err = '23514', err);

  err := null;
  begin update public.competitions set status = 'published' where id = pg_temp.id('c1');
  exception when others then err := sqlerrm; end;
  perform pg_temp.ok('unverified organization cannot publish', err = 'org_not_verified', err);

  err := null;
  begin update public.competitions set organization_id = gen_random_uuid() where id = pg_temp.id('c1');
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('organization cannot be changed', err = '42501', err);

  -- coach (member) sees drafts but cannot change or create
  perform pg_temp.act_as('co');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('member sees the organization''s drafts', n = 2, n::text);
  update public.competitions set name = 'Hacked name' where id = pg_temp.id('c1');
  get diagnostics n = row_count;
  perform pg_temp.ok('member cannot edit', n = 0, n::text);
  err := null;
  begin
    insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (pg_temp.id('org'), 'Coach meet', 'coach-meet', 'road_race', 'club', now(), now());
  exception when others then err := sqlstate; end;
  perform pg_temp.ok('member cannot create', err = '42501', err);

  -- outsider and anon see nothing yet
  perform pg_temp.act_as('out');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('outsider sees no drafts', n = 0, n::text);
  perform pg_temp.act_as('anon');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('public sees no drafts', n = 0, n::text);
end $$;

-- verify the organization (as the database owner, like a platform admin would)
reset role;
update public.organizations set verified_at = now() where id = pg_temp.id('org');

do $$
declare n int; err text; pub timestamptz;
begin
  perform pg_temp.act_as('oa');
  update public.competitions set status = 'published' where id = pg_temp.id('c1');
  select published_at into pub from public.competitions where id = pg_temp.id('c1');
  perform pg_temp.ok('verified organization publishes; published_at set', pub is not null);

  perform pg_temp.act_as('anon');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('public sees only the published one', n = 1, n::text);

  perform pg_temp.act_as('out');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('signed-in outsider sees only the published one', n = 1, n::text);

  -- org admin cannot delete a published competition, can delete a draft
  perform pg_temp.act_as('oa');
  delete from public.competitions where id = pg_temp.id('c1');
  get diagnostics n = row_count;
  perform pg_temp.ok('published competition cannot be deleted', n = 0, n::text);
  delete from public.competitions where slug = 'test-road-10k';
  get diagnostics n = row_count;
  perform pg_temp.ok('draft can be deleted', n = 1, n::text);

  -- unpublish hides it again
  update public.competitions set status = 'draft' where id = pg_temp.id('c1');
  perform pg_temp.act_as('anon');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('unpublished competition is hidden', n = 0, n::text);
end $$;

-- a meet manager (outside the organization) sees that competition and changes nothing
reset role;
insert into public.role_assignments (user_id, role, competition_id) values (pg_temp.id('out'), 'competition_manager', pg_temp.id('c1'));

do $$
declare n int;
begin
  perform pg_temp.act_as('out');
  select count(*) into n from public.competitions where organization_id = pg_temp.id('org');
  perform pg_temp.ok('competition manager sees their competition', n = 1, n::text);
  update public.competitions set venue_name = 'National Stadium' where id = pg_temp.id('c1');
  get diagnostics n = row_count;
  perform pg_temp.ok('competition manager cannot edit it', n = 0, n::text);
  delete from public.competitions where id = pg_temp.id('c1');
  get diagnostics n = row_count;
  perform pg_temp.ok('competition manager cannot delete', n = 0, n::text);
end $$;

reset role;
select pg_temp.ok('audit recorded competition changes',
  (select count(*) from public.audit_log where table_name = 'public.competitions') >= 5);
select pg_temp.ok('anon cannot run accept_invitation (migration 20261215000200)',
  not has_function_privilege('anon', 'public.accept_invitation(text)', 'execute'));
select pg_temp.ok('anon cannot write',
  not has_table_privilege('anon', 'public.competitions', 'insert') and not has_table_privilege('anon', 'public.competitions', 'delete'));

select n, name, pass, detail from t_results order by n;
rollback;
