-- Results save box by box (client: like Roster), so a time typed in the wrong lane must be erasable. History stays
-- append-only: a revision without a status says "cleared", and current_results leaves it out.
alter table public.result_revisions alter column status drop not null;
alter table public.result_revisions add constraint result_revisions_cleared_is_empty
  check (status is not null or (mark is null and wind is null and note is null and tiebreak is null));

create or replace view public.current_results with (security_invoker = true) as
select * from (
  select distinct on (heat_id, entry_id)
    id, event_round_id, heat_id, entry_id, revision_no, status, mark, wind, note, reason, created_by, created_at, tiebreak
  from public.result_revisions
  order by heat_id, entry_id, revision_no desc
) latest
where status is not null;

do $do$
declare def text; changed text;
begin
  -- A null status clears; clearing what is not there changes nothing. Leaving the status out is still a mistake.
  def := replace(pg_get_functiondef('public.save_heat_results(uuid, numeric, jsonb, text)'::regprocedure), chr(13), '');
  changed := replace(def, '    st := (x ->> ''status'')::public.result_status;',
    '    if not x ? ''status'' then
      raise exception ''bad_results'' using errcode = ''22023'';
    end if;
    st := (x ->> ''status'')::public.result_status;');
  changed := replace(changed, '    if not found or cur.status is distinct from st',
    '    if not found and st is null then
      continue;
    end if;
    if not found or cur.status is distinct from st');
  if length(changed) - length(def) < 150 then raise exception 'save_heat_results is not the version this migration expects'; end if;
  execute changed;

  -- Emptying every attempt clears the result they gave.
  def := replace(pg_get_functiondef('public.save_field_attempts(uuid, uuid, jsonb, jsonb, text)'::regprocedure), chr(13), '');
  changed := replace(def, '  if p_result is not null then',
    '  if p_result is null and changed = 1 then
    p_result := ''{"status": null}'';
  end if;
  if p_result is not null then');
  if changed = def then raise exception 'save_field_attempts is not the version this migration expects'; end if;
  execute changed;

  -- A heat is ready to finish, or has started, by its current results, not its history.
  def := replace(pg_get_functiondef('private.guard_heat_approval()'::regprocedure), chr(13), '');
  changed := replace(def, 'from public.result_revisions r where', 'from public.current_results r where');
  if changed = def then raise exception 'guard_heat_approval is not the version this migration expects'; end if;
  execute changed;

  def := replace(pg_get_functiondef('public.public_round_progress(uuid)'::regprocedure), chr(13), '');
  changed := replace(def, 'from public.result_revisions rr', 'from public.current_results rr');
  if changed = def then raise exception 'public_round_progress is not the version this migration expects'; end if;
  execute changed;
end;
$do$;
