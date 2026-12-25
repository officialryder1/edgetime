-- Client feedback 2026-12-25: which World Athletics label a marathon holds. Null = not chosen yet, 'none' = no label.
-- Silver and Bronze were merged into 'label' in 2021; the client still uses them.
alter table public.competition_events
  add column race_label text,
  add constraint competition_events_race_label_check check (
    race_label is null or (event_code = 'Mar' and race_label in ('none', 'label', 'elite', 'gold', 'platinum', 'silver', 'bronze'))
  );
grant select (race_label) on public.competition_events to anon, authenticated;
grant update (race_label) on public.competition_events to authenticated;

-- The label is the race's, not one gender's or age group's: a marathon added later takes the one its meet already has.
create function private.take_race_label()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.race_label := (select e.race_label from public.competition_events e
    where e.competition_id = new.competition_id and e.event_code = 'Mar' and e.race_label is not null limit 1);
  return new;
end;
$$;
revoke all on function private.take_race_label() from public;
create trigger take_race_label before insert on public.competition_events
  for each row when (new.event_code = 'Mar' and new.race_label is null) execute function private.take_race_label();

do $do$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot text := 'where n.id = v.new_id and o.implement_g is not null;';
begin
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  update public.competition_events n set race_label = o.race_label
    from _ev v join public.competition_events o on o.id = v.old_id where n.id = v.new_id and o.race_label is not null;');
end;
$do$;
