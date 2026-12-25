-- Client feedback 2026-12-25. An event's own throwing weight, for meets that differ from the standard table in
-- lib/hurdles.ts. In grams; null = the standard weight for the gender and age group.
alter table public.competition_events add column implement_g integer check (implement_g between 100 and 26000);
grant update (implement_g) on public.competition_events to authenticated;

do $do$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot text := 'where n.id = v.new_id and o.hurdle_cm is not null;';
begin
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  update public.competition_events n set implement_g = o.implement_g
    from _ev v join public.competition_events o on o.id = v.old_id where n.id = v.new_id and o.implement_g is not null;');
end;
$do$;
