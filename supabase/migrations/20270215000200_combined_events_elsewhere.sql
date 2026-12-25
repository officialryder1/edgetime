-- Medals, bests and copying know about the events inside a combined event (20270215000100).
-- Small changes to four long functions, each made in place: pairs of the text there now and the text that replaces it.
-- A text that is not there exactly once stops the migration.
create function pg_temp.patch(f regprocedure, variadic pairs text[])
returns void
language plpgsql
as $$
declare
  def text := pg_get_functiondef(f);
begin
  for i in 1 .. cardinality(pairs) by 2 loop
    if (length(def) - length(replace(def, pairs[i], ''))) <> length(pairs[i]) then raise exception 'patch does not fit %: %', f, pairs[i]; end if;
    def := replace(def, pairs[i], pairs[i + 1]);
  end loop;
  execute def;
end;
$$;

-- Medals and points: a combined event counts with its overall points, once every event in it is official.
select pg_temp.patch('public.competition_scoring(uuid)',
$b$  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
$b$,
$a$  join lateral (
    select a.entry_id, x.status, x.mark, x.tiebreak
    from public.heats h
    join public.heat_assignments a on a.heat_id = h.id
    join public.current_results x on x.heat_id = h.id and x.entry_id = a.entry_id
    where h.event_round_id = r.id
      and not exists (select 1 from public.event_rounds p where p.competition_event_id = ce.id and p.kind = 'part')
    union all
    select t.entry_id, t.overall, case when t.overall = 'ok' then t.total end, null
    from private.combined_results(ce.id) t
    where t.part = 1 and t.official
  ) cr on true
  join public.entries en on en.id = cr.entry_id
$a$,
$b$  join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
$b$, '');

-- PB and SB: an event inside a decathlon counts as that event, and the bests typed on the entry are decathlon points.
select pg_temp.patch('public.round_bests(uuid)',
  'select r.id as round_id, ce.competition_id, ce.event_code,', 'select r.id as round_id, r.part, ce.competition_id, coalesce(r.part_code, ce.event_code) as event_code,',
  'on d.code = ce.event_code', 'on d.code = coalesce(r.part_code, ce.event_code)',
  'en.initial_pb, en.initial_sb,',
  'case when here.part is null then en.initial_pb end as initial_pb, case when here.part is null then en.initial_sb end as initial_sb,',
  'ce on ce.event_code = here.event_code',
  'ce on ce.event_code = here.event_code or ce.event_code in (select p.event_code from private.combined_parts p)',
  'join public.event_rounds r on r.competition_event_id = ce.id',
  'join public.event_rounds r on r.competition_event_id = ce.id and coalesce(r.part_code, ce.event_code) = here.event_code');

-- Copying a meet or an event: the new event already has its events inside, so those only take over time, title and timing.
select pg_temp.patch('public.copy_competition_setup(uuid,uuid)',
$b$v on v.old_id = r.competition_event_id
  on conflict (competition_event_id, kind) do update$b$,
$a$v on v.old_id = r.competition_event_id where r.part is null
  on conflict (competition_event_id, kind, part) do update$a$,
$b$o.kind = r.kind);
$b$,
$a$o.kind = r.kind) and r.part is null;
  update public.event_rounds n set starts_at = r.starts_at + shift, title = r.title, timing = r.timing
    from _ev v join public.event_rounds r on r.competition_event_id = v.old_id where n.competition_event_id = v.new_id and n.part = r.part;
$a$);
select pg_temp.patch('public.set_event_age_groups(uuid,uuid[])',
$b$r where r.competition_event_id = ev.id
    on conflict (competition_event_id, kind) do update set title = excluded.title, timing = excluded.timing;
$b$,
$a$r where r.competition_event_id = ev.id and r.part is null
    on conflict (competition_event_id, kind, part) do update set title = excluded.title, timing = excluded.timing;
    update public.event_rounds n set title = r.title, timing = r.timing
      from public.event_rounds r where r.competition_event_id = ev.id and n.competition_event_id = fresh and n.part = r.part;
$a$);
