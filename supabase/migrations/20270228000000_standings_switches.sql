-- The medal table and the athlete points switch on and off each on their own (client). Until now scoring_points = '{}' meant both off;
-- it is now only the points per place, so switching points off keeps the organizer's own numbers.
alter table public.competitions
  add column medal_table boolean not null default true,
  add column athlete_points boolean not null default true;
grant select (medal_table, athlete_points) on public.competitions to anon, authenticated;
grant update (medal_table, athlete_points) on public.competitions to authenticated;
update public.competitions set medal_table = false, athlete_points = false, scoring_points = default where cardinality(scoring_points) = 0;

-- "Start from a past competition" copies the switches with the points.
do $$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  old text := 'set scoring_points = f.scoring_points,';
begin
  if position(old in def) = 0 then raise exception 'copy_competition_setup changed'; end if;
  execute replace(def, old, old || ' medal_table = f.medal_table, athlete_points = f.athlete_points,');
end $$;
