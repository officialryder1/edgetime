-- Tests for migration 20261214000600_invitations. DEV ONLY; rolls back.
-- Every row of the final result must say pass = true.

begin;

create temp table t_results (n serial, name text, pass boolean, detail text);
grant all on t_results to anon, authenticated;
grant usage, select on sequence t_results_n_seq to anon, authenticated;

create temp table t_ids (k text primary key, v uuid);
grant select on t_ids to anon, authenticated;
insert into t_ids values
  ('oa',  '00000000-0000-4000-8000-0000000000c1'),  -- org admin of the club
  ('inv', '00000000-0000-4000-8000-0000000000c2'),  -- the person invited (confirmed email)
  ('oth', '00000000-0000-4000-8000-0000000000c3'),  -- someone else, confirmed
  ('unc', '00000000-0000-4000-8000-0000000000c4'),  -- invited address, email not confirmed
  ('org', '00000000-0000-4000-8000-0000000000cf');

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role)
select v, k || '@test.edgetime.invalid', case when k = 'unc' then null else now() end,
  jsonb_build_object('full_name', 'Test ' || upper(k)), 'authenticated', 'authenticated'
from t_ids where k <> 'org';

insert into public.organizations (id, name, slug, kind, created_by)
values ((select v from t_ids where k = 'org'), 'Invite Test Club', 'invite-test-club', 'club',
        (select v from t_ids where k = 'oa'));
-- the creator trigger makes 'oa' the org admin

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

create function pg_temp.h(t text) returns text language sql as $$
  select encode(extensions.digest(t, 'sha256'), 'hex');
$$;

do $$
declare
  org uuid := (select v from t_ids where k = 'org');
  n int;
  err text;
  st text;
  hint text;
  got uuid;
begin
  -- org admin creates invitations
  perform pg_temp.act_as('oa');
  insert into public.invitations (organization_id, email, role, token_hash)
  values (org, 'inv@test.edgetime.invalid', 'coach', pg_temp.h('tok-good')),
         (org, 'unc@test.edgetime.invalid', 'coach', pg_temp.h('tok-unc')),
         (org, 'inv@test.edgetime.invalid', 'club_manager', pg_temp.h('tok-revoke'));
  select count(*) into n from public.invitations where organization_id = org;
  perform pg_temp.ok('org admin creates and sees invitations', n = 3, n::text);

  -- invited_by is forced to the caller
  select count(*) into n from public.invitations where invited_by = (select v from t_ids where k = 'oa');
  perform pg_temp.ok('invited_by set to the inviter', n = 3);

  -- org admin cannot grant platform_admin through an invite
  err := null;
  begin
    insert into public.invitations (organization_id, email, role, token_hash)
    values (org, 'x@test.edgetime.invalid', 'platform_admin', pg_temp.h('tok-pa'));
  exception when others then err := sqlstate;
  end;
  perform pg_temp.ok('invite cannot carry platform_admin', err = '23514', err);

  -- org admin cancels one
  update public.invitations set revoked_at = now() where token_hash = pg_temp.h('tok-revoke');
  get diagnostics n = row_count;
  perform pg_temp.ok('org admin cancels an invitation', n = 1);

  -- outsider cannot see, create or cancel
  perform pg_temp.act_as('oth');
  select count(*) into n from public.invitations;
  perform pg_temp.ok('outsider sees no invitations', n = 0);
  err := null;
  begin
    insert into public.invitations (organization_id, email, role, token_hash)
    values (org, 'oth@test.edgetime.invalid', 'org_admin', pg_temp.h('tok-self'));
  exception when others then err := sqlstate;
  end;
  perform pg_temp.ok('outsider cannot create an invitation', err = '42501', err);
  err := null;
  begin
    update public.invitations set accepted_at = now() where true;
  exception when others then err := sqlstate;
  end;
  perform pg_temp.ok('nobody can mark accepted directly', err = '42501', err);

  -- anon preview: only with the token, masked email
  perform pg_temp.act_as('anon');
  select status, email_hint into st, hint from public.invitation_preview('tok-good');
  perform pg_temp.ok('anon previews with token', st = 'open' and hint = 'i•••@test.edgetime.invalid', st || ' ' || hint);
  select count(*) into n from public.invitation_preview('wrong-token');
  perform pg_temp.ok('unknown token previews nothing', n = 0);
  select status into st from public.invitation_preview('tok-revoke');
  perform pg_temp.ok('cancelled invite previews as revoked', st = 'revoked', st);
  err := null;
  begin perform public.accept_invitation('tok-good'); exception when others then err := sqlstate; end;
  perform pg_temp.ok('anon cannot accept', err = '42501', err);

  -- wrong account cannot accept
  perform pg_temp.act_as('oth');
  err := null;
  begin perform public.accept_invitation('tok-good'); exception when others then err := sqlerrm; end;
  perform pg_temp.ok('other account refused (wrong_email)', err = 'wrong_email', err);

  -- unconfirmed email cannot accept
  perform pg_temp.act_as('unc');
  err := null;
  begin perform public.accept_invitation('tok-unc'); exception when others then err := sqlerrm; end;
  perform pg_temp.ok('unconfirmed email refused', err = 'email_unconfirmed', err);

  -- invited person: cancelled invite refused, good one accepted once
  perform pg_temp.act_as('inv');
  err := null;
  begin perform public.accept_invitation('tok-revoke'); exception when others then err := sqlerrm; end;
  perform pg_temp.ok('cancelled invite refused', err = 'revoked', err);

  got := public.accept_invitation('tok-good');
  perform pg_temp.ok('invited person accepts', got = org);
  select count(*) into n from public.role_assignments
  where user_id = (select v from t_ids where k = 'inv') and organization_id = org and role = 'coach';
  perform pg_temp.ok('role granted on accept', n = 1);
  err := null;
  begin perform public.accept_invitation('tok-good'); exception when others then err := sqlerrm; end;
  perform pg_temp.ok('link works only once', err = 'accepted', err);
end $$;

-- expiry (as owner, to backdate)
reset role;
update public.invitations set expires_at = now() - interval '1 minute' where token_hash = pg_temp.h('tok-unc');
update auth.users set email_confirmed_at = now() where email = 'unc@test.edgetime.invalid';
do $$
declare err text;
begin
  perform pg_temp.act_as('unc');
  begin perform public.accept_invitation('tok-unc'); exception when others then err := sqlerrm; end;
  perform pg_temp.ok('expired invite refused', err = 'expired', err);
end $$;

reset role;
select pg_temp.ok('audit recorded invitation changes',
  (select count(*) from public.audit_log where table_name = 'public.invitations') >= 5);
select pg_temp.ok('anon has no direct table access',
  not has_table_privilege('anon', 'public.invitations', 'select'));

select n, name, pass, detail from t_results order by n;
rollback;
