-- Decathlon for men, heptathlon for women (20270125000000_one_sex_events). Run on dev with execute_sql; it rolls back.
-- Expect passed = total (6). Uses the dev Benin Open and the organizer f099e6ee….
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to authenticated;
do $$
declare comp uuid := '616be094-533c-43fc-88b7-daa192e1f66a'; g uuid; old_one uuid; hidden_now boolean;
begin
  -- A women's decathlon from before the rule, put in with the check off.
  alter table public.competition_events disable trigger competition_events_guard;
  insert into public.competition_events (competition_id, event_code, sex) values (comp, 'Dec', 'women') returning id into old_one;
  alter table public.competition_events enable trigger competition_events_guard;

  perform set_config('request.jwt.claims', json_build_object('sub', 'f099e6ee-3ccd-4c4e-92a9-8fd2180535f9', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.age_groups (competition_id, name) values (comp, 'Zz Any') returning id into g;
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, 'Dec', 'women', g); insert into r values ('no women''s decathlon', false);
  exception when check_violation then insert into r values ('no women''s decathlon', sqlerrm = 'wrong_sex_for_event'); end;
  begin insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, 'Hep', 'men', g); insert into r values ('no men''s heptathlon', false);
  exception when check_violation then insert into r values ('no men''s heptathlon', sqlerrm = 'wrong_sex_for_event'); end;
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, 'Dec', 'men', g), (comp, 'Hep', 'women', g);
  insert into r values ('men''s decathlon and women''s heptathlon are added', true);
  insert into public.competition_events (competition_id, event_code, sex, age_group_id) values (comp, 'Pen', 'men', g), (comp, 'Pen', 'women', g);
  insert into r values ('the pentathlon stays open to both', true);
  update public.competition_events set hidden = true where id = old_one returning hidden into hidden_now;
  insert into r values ('an older women''s decathlon can still be hidden', hidden_now);
  delete from public.competition_events where id = old_one;
  insert into r values ('and removed', not exists (select 1 from public.competition_events where id = old_one));
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
