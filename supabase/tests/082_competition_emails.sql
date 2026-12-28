-- Emails to registered athletes (20270309000000). Run on dev with execute_sql; it rolls back. Expect passed = total (15).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare m uuid := gen_random_uuid(); other uuid := gen_random_uuid(); yes uuid := gen_random_uuid(); wait uuid := gen_random_uuid(); no uuid := gen_random_uuid(); out_ uuid := gen_random_uuid(); raw uuid := gen_random_uuid();
  org uuid; comp uuid; ev uuid; ent uuid; ent2 uuid; ath uuid; ath2 uuid; c record; t text[]; e text; one uuid := gen_random_uuid(); i int;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) select u, u || '@example.test', case when u <> raw then now() end, '{"full_name":"Zz Test"}'::jsonb from unnest(array[m, other, yes, wait, no, out_, raw]) u;
  insert into public.organizations (name, slug, kind, created_by, verified_at) values ('Zz Mail Club', 'zz-mail-club-82', 'club', m, now()) returning id into org;
  insert into public.competitions (organization_id, name, slug, profile, level, starts_at, ends_at)
    values (org, 'Zz Mail Meet', 'zz-mail-82', 'track_and_field', 'club', now() + interval '30 days', now() + interval '31 days') returning id into comp;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, '100m', 'men') returning id into ev;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'In', 'male', '2000-01-01') returning id into ath;
  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth) values (org, 'Zz', 'Out', 'male', '2000-01-01') returning id into ath2;
  insert into public.entries (competition_id, competition_event_id, athlete_id) values (comp, ev, ath) returning id into ent;
  insert into public.entries (competition_id, competition_event_id, athlete_id, status) values (comp, ev, ath2, 'scratched') returning id into ent2;
  insert into public.registrations (competition_id, competition_event_id, user_id, status, entry_id) values
    (comp, ev, yes, 'accepted', ent), (comp, ev, wait, 'pending', null), (comp, ev, no, 'declined', null), (comp, ev, out_, 'accepted', ent2), (comp, ev, raw, 'pending', null);

  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.start_competition_email(gen_random_uuid(), comp, 'all', 'x', 'y'); e := null; exception when insufficient_privilege then e := sqlerrm; end;
  insert into r values ('someone else cannot send', e is not distinct from 'not_allowed');
  begin perform public.competition_email_counts(comp); e := null; exception when insufficient_privilege then e := sqlerrm; end;
  insert into r values ('someone else cannot count', e is not distinct from 'not_allowed');

  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  select * into c from public.competition_email_counts(comp);
  insert into r values ('counts', c.everyone = 3 and c.accepted = 1);
  t := public.start_competition_email(one, comp, 'accepted', ' Report time ', 'Be here at 8');
  insert into r values ('accepted: only a standing entry', t = array[yes || '@example.test']);
  insert into r values ('the message is kept', exists (select 1 from public.competition_emails where id = one and subject = 'Report time' and recipients = 1 and sent is null and sent_by = m));
  begin perform public.start_competition_email(one, comp, 'all', 'x', 'y'); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('the same send twice is refused', e is not distinct from 'already_sent');
  t := public.start_competition_email(gen_random_uuid(), comp, 'all', 'x', 'y');
  insert into r values ('all: waiting and accepted, not declined or unconfirmed', cardinality(t) = 3 and not (no || '@example.test') = any(t) and not (raw || '@example.test') = any(t));
  perform public.finish_competition_email(one, 99);
  perform public.finish_competition_email(one, 0);
  insert into r values ('reported once, never above the recipients', (select sent from public.competition_emails where id = one) = 1);
  begin perform public.start_competition_email(gen_random_uuid(), comp, 'someone', 'x', 'y'); e := null; exception when others then e := sqlstate; end;
  insert into r values ('an unknown audience is refused', e = '23514');
  begin insert into public.competition_emails (id, competition_id, audience, subject, body, recipients) values (gen_random_uuid(), comp, 'all', 'x', 'y', 1); e := null; exception when insufficient_privilege then e := sqlstate; end;
  insert into r values ('no writing past the function', e = '42501');
  for i in 1..3 loop perform public.start_competition_email(gen_random_uuid(), comp, 'accepted', 'x', 'y'); end loop;
  begin perform public.start_competition_email(gen_random_uuid(), comp, 'accepted', 'x', 'y'); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('the sixth in a day is refused', e is not distinct from 'too_many_emails');

  perform set_config('request.jwt.claims', json_build_object('sub', yes, 'role', 'authenticated')::text, true);
  insert into r values ('athletes do not read the messages', not exists (select 1 from public.competition_emails));
  insert into r values ('visitors cannot call it', not has_function_privilege('anon', 'public.start_competition_email(uuid,uuid,text,text,text)', 'execute') and not has_function_privilege('anon', 'public.competition_email_counts(uuid)', 'execute'));
  insert into r values ('the list of accounts is private', not has_function_privilege('authenticated', 'private.registered_accounts(uuid,text)', 'execute'));
  perform set_config('role', 'postgres', true);
  delete from public.competition_emails;
  insert into public.competition_emails (id, competition_id, audience, subject, body, recipients, sent) values (gen_random_uuid(), comp, 'all', 'x', 'y', 90, 68);
  insert into public.competition_emails (id, competition_id, audience, subject, body, recipients, sent) select gen_random_uuid(), comp, 'all', 'x', 'y', 90, 0 from generate_series(1, 5);
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  begin perform public.start_competition_email(gen_random_uuid(), comp, 'all', 'x', 'y'); e := null; exception when check_violation then e := sqlerrm; end;
  insert into r values ('all meets together stay under the daily number, and failed ones do not count', e is not distinct from 'daily_limit' and cardinality(public.start_competition_email(gen_random_uuid(), comp, 'accepted', 'x', 'y')) = 1);
end $$;
select count(*) filter (where ok) passed, count(*) total, string_agg(name, '; ') filter (where ok is not true) failed from r;
rollback;
