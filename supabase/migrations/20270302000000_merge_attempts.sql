-- Two officials, one athlete: a page that was open for a while must not erase an attempt saved since.
-- The app now adds the changed boxes to what is saved and sends along what it read (p_expected). If that is no longer
-- what is saved, nothing changes and the app reads again. The heat is locked, so saves go one after the other.
-- Without p_expected it works as before, for the site version still running while this goes live.
drop function public.save_field_attempts(uuid, uuid, jsonb, jsonb, text);
create function public.save_field_attempts(p_heat uuid, p_entry uuid, p_attempts jsonb, p_result jsonb, p_reason text, p_expected jsonb default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  h record;
  changed integer := 0;
  old_set jsonb;
  new_set jsonb;
  seen_set jsonb;
begin
  select id, event_round_id, wind into h from public.heats where id = p_heat for update;
  if not found or not private.can_enter_results(h.event_round_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.heat_assignments a where a.heat_id = p_heat and a.entry_id = p_entry) then
    raise exception 'not_on_start_list' using errcode = '23514';
  end if;
  if p_attempts is null or jsonb_typeof(p_attempts) <> 'array' or jsonb_array_length(p_attempts) > 60 then
    raise exception 'bad_attempts' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('n', attempt_no, 'h', height, 'o', outcome, 'm', mark, 'w', wind)
      order by attempt_no, height), '[]')
    into old_set from public.field_attempts where heat_id = p_heat and entry_id = p_entry;
  if p_expected is not null then
    select coalesce(jsonb_agg(jsonb_build_object('n', (a ->> 'attempt_no')::smallint, 'h', (a ->> 'height')::integer,
        'o', a ->> 'outcome', 'm', (a ->> 'mark')::integer, 'w', (a ->> 'wind')::numeric(3,1))
        order by (a ->> 'attempt_no')::smallint, (a ->> 'height')::integer), '[]')
      into seen_set from jsonb_array_elements(p_expected) a;
    if old_set is distinct from seen_set then
      raise exception 'attempts_changed' using errcode = '55000';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', (a ->> 'attempt_no')::smallint, 'h', (a ->> 'height')::integer,
      'o', a ->> 'outcome', 'm', (a ->> 'mark')::integer, 'w', (a ->> 'wind')::numeric(3,1))
      order by (a ->> 'attempt_no')::smallint, (a ->> 'height')::integer), '[]')
    into new_set from jsonb_array_elements(p_attempts) a;

  if old_set is distinct from new_set then
    perform set_config('edgetime.reason', coalesce(p_reason, ''), true);
    delete from public.field_attempts where heat_id = p_heat and entry_id = p_entry;
    insert into public.field_attempts (event_round_id, heat_id, entry_id, attempt_no, height, outcome, mark, wind)
      select h.event_round_id, p_heat, p_entry, (a ->> 'attempt_no')::smallint, (a ->> 'height')::integer,
        a ->> 'outcome', (a ->> 'mark')::integer, (a ->> 'wind')::numeric
      from jsonb_array_elements(p_attempts) a;
    changed := 1;
  end if;

  if p_result is null and changed = 1 then
    p_result := '{"status": null}';
  end if;
  if p_result is not null then
    changed := changed + public.save_heat_results(p_heat, h.wind, jsonb_build_array(p_result || jsonb_build_object('entry', p_entry)), p_reason);
  end if;
  return changed;
end;
$$;
revoke all on function public.save_field_attempts(uuid, uuid, jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function public.save_field_attempts(uuid, uuid, jsonb, jsonb, text, jsonb) to authenticated;

-- Ten attempts leave up to nine other marks to break a tie; the limit was still that of six attempts.
alter table public.result_revisions
  drop constraint result_revisions_tiebreak_check,
  add constraint result_revisions_tiebreak_check check (cardinality(tiebreak) <= 9);
