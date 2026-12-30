-- The information PDF (20270311000000). Run on dev with execute_sql; it rolls back. Expect passed = total (9).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
do $$
declare boss uuid := gen_random_uuid(); mgr uuid := gen_random_uuid(); judge uuid := gen_random_uuid(); rival uuid := gen_random_uuid(); org uuid; org2 uuid; m uuid; other uuid; n int; e text;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', now(), '{"full_name":"Zz Test"}'::jsonb from unnest(array[boss, mgr, judge, rival]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Pdf Club', 'zz-pdf-84', 'club', boss, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org, 'Zz Pdf', 'zz-pdf-84', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into m;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Pdf Other', 'zz-pdf-84-other', 'club', rival, now()) returning id into org2;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at) values (org2, 'Zz Pdf 2', 'zz-pdf-84b', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into other;
  insert into public.role_assignments (user_id, role, competition_id) values (mgr, 'competition_manager', m), (judge, 'results_official', m);
  insert into r select 'the bucket takes PDFs, up to 5 MB', file_size_limit = 5242880 and 'application/pdf' = any (allowed_mime_types) and 'image/webp' = any (allowed_mime_types) from storage.buckets where id = 'competition-banners';

  perform set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin insert into storage.objects (bucket_id, name) values ('competition-banners', m || '/a.pdf'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  update public.competitions set info_pdf_path = m || '/a.pdf' where id = m;
  get diagnostics n = row_count;
  insert into r values ('a manager cannot add it', e is not distinct from 'refused' and n = 0);
  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  insert into storage.objects (bucket_id, name) values ('competition-banners', m || '/a.pdf');
  update public.competitions set info_pdf_path = m || '/a.pdf' where id = m;
  insert into r values ('the organization admin adds it', (select info_pdf_path = m || '/a.pdf' from public.competitions where id = m));
  begin insert into storage.objects (bucket_id, name) values ('competition-banners', other || '/a.pdf'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('not to another meet', e is not distinct from 'refused');
  begin update public.competitions set info_pdf_path = other || '/a.pdf' where id = m; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('nor another meet''s file', e is not distinct from 'refused');
  begin update public.competitions set info_pdf_path = m || '/a.html' where id = m; e := null; exception when check_violation then e := 'refused'; end;
  insert into r values ('only a .pdf', e is not distinct from 'refused');

  perform set_config('request.jwt.claims', json_build_object('sub', judge, 'role', 'authenticated')::text, true);
  begin insert into storage.objects (bucket_id, name) values ('competition-banners', m || '/b.pdf'); e := null; exception when insufficient_privilege then e := 'refused'; end;
  insert into r values ('an official cannot upload', e is not distinct from 'refused');
  update public.competitions set info_pdf_path = null where id = m;
  get diagnostics n = row_count;
  insert into r values ('nor take it off', n = 0);
  perform set_config('role', 'postgres', true);
  update public.competitions set status = 'published' where id = m;
  perform set_config('role', 'anon', true);
  insert into r values ('visitors see it on a published meet', (select info_pdf_path is not null from public.competitions where id = m));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
