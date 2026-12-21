-- Sponsor details (20270113000000_sponsor_details). Run on dev with execute_sql; it rolls back. Expect passed = total (9).
-- Uses the dev Benin Open (616be094…) and one of its organization's admins as the manager. Fictional sponsor.
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; mgr uuid; n int;
begin
  select ra.user_id into mgr from public.role_assignments ra join public.competitions c on c.organization_id = ra.organization_id
    where c.id = comp and ra.role = 'org_admin' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  update public.competitions set sponsor_about = 'Bluetrack Foods makes breakfast cereals in Benin City.', sponsor_email = 'hello@example.com',
    sponsor_phone = '+234 803 000 0000', sponsor_facebook = 'https://www.facebook.com/example', sponsor_x = 'https://x.com/example',
    sponsor_instagram = 'https://www.instagram.com/example', sponsor_linkedin = 'https://ng.linkedin.com/company/example' where id = comp;
  get diagnostics n = row_count;
  insert into r values ('manager saves all sponsor details', n = 1);
  begin update public.competitions set sponsor_instagram = 'https://www.facebook.com/example' where id = comp; insert into r values ('instagram field refuses a facebook link', false);
  exception when check_violation then insert into r values ('instagram field refuses a facebook link', true); end;
  begin update public.competitions set sponsor_x = 'http://x.com/example' where id = comp; insert into r values ('plain http refused', false);
  exception when check_violation then insert into r values ('plain http refused', true); end;
  begin update public.competitions set sponsor_email = 'not an email' where id = comp; insert into r values ('bad email refused', false);
  exception when check_violation then insert into r values ('bad email refused', true); end;
  begin update public.competitions set sponsor_phone = 'call me' where id = comp; insert into r values ('bad phone refused', false);
  exception when check_violation then insert into r values ('bad phone refused', true); end;
  begin update public.competitions set sponsor_about = repeat('a', 2001) where id = comp; insert into r values ('write-up over 2000 refused', false);
  exception when check_violation then insert into r values ('write-up over 2000 refused', true); end;
  update public.competitions set sponsor_x = 'https://twitter.com/example' where id = comp;
  insert into r values ('twitter.com still accepted for X', (select sponsor_x from public.competitions where id = comp) = 'https://twitter.com/example');
  reset role;

  execute 'set local role anon';
  insert into r values ('public reads the details of a published meet', (select sponsor_email from public.competitions where id = comp) = 'hello@example.com');
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  update public.competitions set sponsor_about = 'Hijacked' where id = comp;
  get diagnostics n = row_count;
  insert into r values ('stranger cannot change them', n = 0);
  reset role;
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, ', ') filter (where not ok) failed from r;
rollback;
