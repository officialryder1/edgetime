-- Two athletes in one lane in the 800m (client, 1 Jan 2027; World Athletics Technical Rule 20.4, note i). A place is the
-- lane, 2, or a half of it, 2.1 and 2.2, so it reads and sorts the same everywhere.
alter table public.heat_assignments drop constraint heat_assignments_position_check;
alter table public.heat_assignments alter column position type numeric(4, 1);
alter table public.heat_assignments add constraint heat_assignments_position_check
  check (position between 1 and 99.2 and position % 1 in (0, 0.1, 0.2));

-- The entry must be in the round's event, and a lane must exist in the heat. A lane is held whole or by halves: whoever
-- joins somebody in a lane makes them the other half.
create or replace function private.guard_heat_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lane_count smallint;
  halves boolean;
  taken numeric[];
begin
  if not exists (
    select 1 from public.entries en join public.event_rounds r on r.competition_event_id = en.competition_event_id
    where en.id = new.entry_id and r.id = new.event_round_id
  ) then
    raise exception 'entry_other_event' using errcode = '23514';
  end if;
  select h.lanes, h.lanes is not null and d.distance_m = 800 and d.category = 'middle_distance' into lane_count, halves
  from public.heats h
  join public.event_rounds r on r.id = h.event_round_id
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.event_definitions d on d.code = coalesce(r.part_code, ce.event_code)
  where h.id = new.heat_id;
  if lane_count is not null and trunc(new.position) > lane_count then
    raise exception 'no_such_lane' using errcode = '23514';
  end if;
  if new.position % 1 > 0 and not coalesce(halves, false) then
    raise exception 'one_per_lane' using errcode = '23514';
  end if;
  if halves then
    if new.position % 1 > 0 then
      update public.heat_assignments a set position = trunc(new.position) + 0.3 - new.position % 1
      where a.heat_id = new.heat_id and a.position = trunc(new.position) and a.id <> new.id;
    else
      select array_agg(a.position) into taken from public.heat_assignments a
      where a.heat_id = new.heat_id and a.id <> new.id and trunc(a.position) = new.position and a.position % 1 > 0;
      if cardinality(taken) > 1 then
        raise exception 'lane_full' using errcode = '23514';
      elsif cardinality(taken) = 1 then
        new.position := new.position + 0.3 - taken[1] % 1;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.save_start_list(p_round uuid, p_lanes integer, p_heats jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  i integer;
  heat uuid;
  placed integer := 0;
  n integer;
begin
  if not private.can_manage_round(p_round) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_heats is null or jsonb_typeof(p_heats) <> 'array' or jsonb_array_length(p_heats) > 99 then
    raise exception 'bad_start_list' using errcode = '22023';
  end if;

  delete from public.heats where event_round_id = p_round;

  for i in 0 .. jsonb_array_length(p_heats) - 1 loop
    insert into public.heats (event_round_id, number, lanes)
    values (p_round, i + 1, p_lanes)
    returning id into heat;

    insert into public.heat_assignments (event_round_id, heat_id, entry_id, position)
    select p_round, heat, (x ->> 'entry')::uuid, (x ->> 'position')::numeric
    from jsonb_array_elements(p_heats -> i) x;
    get diagnostics n = row_count;
    placed := placed + n;
  end loop;

  return placed;
end;
$$;

-- The same two functions with the place as a number with a decimal. Their types changed, so they are made anew.
do $$
declare def text;
begin
  def := replace(pg_get_functiondef('public.move_start_list_place(uuid, uuid, integer)'::regprocedure), 'p_position integer', 'p_position numeric');
  if def !~ 'p_position numeric' then raise exception 'move_start_list_place is not the version this migration expects'; end if;
  drop function public.move_start_list_place(uuid, uuid, integer);
  execute def;
  def := replace(pg_get_functiondef('public.public_round_heats(uuid)'::regprocedure), '"position" integer', '"position" numeric');
  if def !~ '"position" numeric' then raise exception 'public_round_heats is not the version this migration expects'; end if;
  drop function public.public_round_heats(uuid);
  execute def;
end $$;
revoke all on function public.move_start_list_place(uuid, uuid, numeric) from public, anon;
grant execute on function public.move_start_list_place(uuid, uuid, numeric) to authenticated, service_role;
revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated, service_role;
