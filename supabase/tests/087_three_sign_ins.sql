-- Three sign-ins per account (20270316000000_three_sign_ins). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (6). Makes two accounts of its own.
begin;
create temp table r(name text, ok boolean) on commit drop;
do $$
declare me uuid := gen_random_uuid(); other uuid := gen_random_uuid(); s uuid[] := array(select gen_random_uuid() from generate_series(1, 5));
begin
  insert into auth.users (id, email, aud, role) values (me, 'zz-shared@example.test', 'authenticated', 'authenticated'), (other, 'zz-other@example.test', 'authenticated', 'authenticated');
  insert into auth.sessions (id, user_id, created_at) values (gen_random_uuid(), other, now() - interval '9 days');
  insert into auth.sessions (id, user_id, created_at) values (s[1], me, now() - interval '3 days');
  insert into auth.sessions (id, user_id, created_at) values (s[2], me, now() - interval '2 days');
  insert into auth.sessions (id, user_id, created_at) values (s[3], me, now() - interval '1 day');
  insert into r values ('three devices stay signed in', (select count(*) = 3 from auth.sessions where user_id = me));

  -- The oldest sign-in is still in use; the second has been quiet the longest.
  update auth.sessions set refreshed_at = now() at time zone 'utc' where id = s[1];
  insert into auth.sessions (id, user_id, created_at) values (s[4], me, now());
  insert into r values ('a fourth leaves three', (select count(*) = 3 from auth.sessions where user_id = me));
  insert into r values ('the quietest one goes', not exists (select 1 from auth.sessions where id = s[2]));
  insert into r values ('one in use stays, however old', exists (select 1 from auth.sessions where id = s[1]));
  insert into r values ('the new one is in', exists (select 1 from auth.sessions where id = s[4]));
  insert into r values ('other accounts are left alone', (select count(*) = 1 from auth.sessions where user_id = other));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
