-- Client, 2026-12-25: a bar height can be corrected at the top of the table, after athletes have jumped at it.
-- What they did there, and the results it gave, move with it in one go. The order of the bars stays, so nothing else
-- changes: not who cleared, not the failures that split ties. Runs as the caller: row level security decides.
create function public.move_bar(p_heat uuid, p_from integer, p_to integer) returns void
language plpgsql set search_path to '' as $$
declare
  h record;
  moved jsonb;
begin
  select id, event_round_id, wind, bar_heights into h from public.heats where id = p_heat for update;
  if not found or not private.can_enter_results(h.event_round_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.heat_approvals a where a.heat_id = p_heat and a.revoked_at is null) then
    raise exception 'reason_required' using errcode = '23514';
  end if;
  if (p_from = any (h.bar_heights)) is not true or exists (
    select 1 from (
      select unnest(h.bar_heights) as height
      union select f.height from public.field_attempts f where f.heat_id = p_heat and f.height is not null
    ) bars where bars.height <> p_from and bars.height between least(p_from, p_to) and greatest(p_from, p_to)
  ) then
    raise exception 'bar_order' using errcode = '23514';
  end if;
  if p_from = p_to then return; end if;

  update public.heats set bar_heights = array_replace(bar_heights, p_from, p_to) where id = p_heat;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.field_attempts (event_round_id, heat_id, entry_id, height, outcome)
    select event_round_id, heat_id, entry_id, p_to, outcome from public.field_attempts where heat_id = p_heat and height = p_from;
  delete from public.field_attempts where heat_id = p_heat and height = p_from;
  select jsonb_agg(jsonb_build_object('entry', r.entry_id, 'status', r.status, 'mark', p_to, 'wind', r.wind, 'note', r.note, 'tiebreak', r.tiebreak))
    into moved from public.current_results r where r.heat_id = p_heat and r.mark = p_from;
  if moved is not null then
    perform public.save_heat_results(p_heat, h.wind, moved, '');
  end if;
end;
$$;
revoke execute on function public.move_bar(uuid, integer, integer) from public, anon;
grant execute on function public.move_bar(uuid, integer, integer) to authenticated;
