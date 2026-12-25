-- How a race's times are taken, chosen per round on Schedule: by hand (typed on Results) or F.A.T. (fully automatic,
-- electronic timing). Empty means not chosen.
alter table public.event_rounds add column timing text check (timing in ('hand', 'fat'));
grant insert (timing), update (timing) on public.event_rounds to authenticated;

-- Copying a meet's setup, and giving an event another age group, keep it.
do $do$
declare def text; changed text;
begin
  def := replace(pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure), chr(13), '');
  changed := replace(def, 'advance_by_time, title)', 'advance_by_time, title, timing)');
  changed := replace(changed, 'r.advance_by_time, r.title', 'r.advance_by_time, r.title, r.timing');
  changed := replace(changed, 'title = excluded.title', 'title = excluded.title, timing = excluded.timing');
  if length(changed) - length(def) <> length(', timing' || ', r.timing' || ', timing = excluded.timing') then
    raise exception 'copy_competition_setup is not the version this migration expects';
  end if;
  execute changed;

  def := replace(pg_get_functiondef('public.set_event_age_groups(uuid, uuid[])'::regprocedure), chr(13), '');
  changed := replace(def, 'kind, title, advance_by_place, advance_by_time)', 'kind, title, advance_by_place, advance_by_time, timing)');
  changed := replace(changed, 'r.advance_by_place, r.advance_by_time', 'r.advance_by_place, r.advance_by_time, r.timing');
  changed := replace(changed, 'title = excluded.title', 'title = excluded.title, timing = excluded.timing');
  if length(changed) - length(def) <> length(', timing' || ', r.timing' || ', timing = excluded.timing') then
    raise exception 'set_event_age_groups is not the version this migration expects';
  end if;
  execute changed;
end;
$do$;
