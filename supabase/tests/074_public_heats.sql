-- public_heats (20270301000000): what the public list shows of each heat. Run on dev with execute_sql; it rolls back. Expect passed = total (5).
-- Source: dev Benin Open (616be094…, published) and Zz Results Meet (8a5f1144…, a draft).
begin;
create temp table r(name text, ok boolean) on commit drop;
grant all on r to anon;
create temp table want on commit drop as
  select (select count(*) from public.heats h join public.event_rounds er on er.id = h.event_round_id join public.competition_events ce on ce.id = er.competition_event_id where ce.competition_id = '616be094-533c-43fc-88b7-daa192e1f66a' and not ce.hidden) as heats;
grant select on want to anon;
do $$
begin
  perform set_config('role', 'anon', true);
  insert into r values ('a visitor sees every heat of a published meet', (select count(*) from public.public_heats('616be094-533c-43fc-88b7-daa192e1f66a')) = (select heats from want));
  insert into r values ('a round adds up to its progress', not exists (
    select 1 from (select event_round_id, count(*) n, count(*) filter (where started) s, count(*) filter (where official) o from public.public_heats('616be094-533c-43fc-88b7-daa192e1f66a') group by 1) h
    join public.public_round_progress('616be094-533c-43fc-88b7-daa192e1f66a') p using (event_round_id) where (h.n, h.s, h.o) is distinct from (p.heats::bigint, p.started::bigint, p.official::bigint)));
  insert into r values ('some heat has started', exists (select 1 from public.public_heats('616be094-533c-43fc-88b7-daa192e1f66a') where started));
  insert into r values ('a visitor sees nothing of a draft', not exists (select 1 from public.public_heats('8a5f1144-d1c1-48f1-8609-ad6f4ff66bfd')));
  perform set_config('role', 'postgres', true);
  update public.competition_events set hidden = true where competition_id = '616be094-533c-43fc-88b7-daa192e1f66a';
  perform set_config('role', 'anon', true);
  insert into r values ('nor of a hidden event', not exists (select 1 from public.public_heats('616be094-533c-43fc-88b7-daa192e1f66a')));
  perform set_config('role', 'postgres', true);
end $$;
select count(*) filter (where ok) as passed, count(*) as total, string_agg(name, '; ') filter (where ok is not true) as failed from r;
rollback;
