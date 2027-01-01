-- The invitation page names a category only in athletics (20270326000000). Run on dev with execute_sql; it rolls back. Expect passed = total (2).
begin;
create temp table r(name text, ok boolean) on commit drop;
do $$
declare boss uuid := gen_random_uuid(); org uuid; m uuid; ev uuid; s record;
begin
  insert into auth.users (id, email) values (boss, boss || '@example.test');
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Inv Club', 'zz-inv-club-95', 'club', boss, now()) returning id into org;
  for s in select * from (values ('swimming', 'SwFree50', null::text[]), ('track_and_field', '100m', array['track'])) v(sport, code, kinds) loop
    insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz ' || s.sport, 'zz-95-' || replace(s.sport, '_', '-'), s.sport::public.competition_profile, 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
    insert into public.competition_events (competition_id, event_code, sex) values (m, s.code, 'men') returning id into ev;
    insert into public.invitations (organization_id, competition_id, email, role, event_ids, token_hash, invited_by)
      values (org, m, 'zz-95@example.test', 'referee', array[ev], encode(extensions.digest('zz95' || s.sport, 'sha256'), 'hex'), boss);
    insert into r values (s.sport, (select event_kinds is not distinct from s.kinds and status = 'open' from public.invitation_preview('zz95' || s.sport)));
  end loop;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
