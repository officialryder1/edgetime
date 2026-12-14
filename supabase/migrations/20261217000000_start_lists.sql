-- Organizer console step 4a: heats (groups in field events) and start lists.
-- heats: the race units of one round, numbered 1, 2, 3… `lanes` is set for lane events and caps the positions.
-- heat_assignments: an entry placed in a heat at a position (the lane in lane events, the running or
--   competing order otherwise). One place per entry per round; one athlete per position per heat.
--   The position constraint is deferred so two athletes can swap places in one transaction.
-- Seeding is computed by the app (lib/seeding.ts) and saved whole by save_start_list(), so a start list is
-- never half written. move_start_list_place() moves one athlete and swaps with whoever held that place.
-- Start lists name athletes, so only the competition's managers see them for now; public start lists come
-- with the public results pages, through a view without birth dates.

create table public.heats (
  id uuid primary key default gen_random_uuid(),
  event_round_id uuid not null references public.event_rounds (id) on delete cascade,
  number smallint not null check (number between 1 and 99),
  lanes smallint check (lanes between 1 and 12),
  created_at timestamptz not null default now(),
  constraint heats_unique_number unique (event_round_id, number),
  constraint heats_round_id unique (event_round_id, id)
);

create table public.heat_assignments (
  id uuid primary key default gen_random_uuid(),
  event_round_id uuid not null,
  heat_id uuid not null,
  entry_id uuid not null references public.entries (id) on delete cascade,
  position smallint not null check (position between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The heat must belong to the same round, also after a move.
  constraint heat_assignments_heat_same_round foreign key (event_round_id, heat_id)
    references public.heats (event_round_id, id) on delete cascade,
  constraint heat_assignments_once_per_round unique (event_round_id, entry_id),
  constraint heat_assignments_unique_position unique (heat_id, position) deferrable initially deferred
);

create index heat_assignments_round_heat_idx on public.heat_assignments (event_round_id, heat_id);
create index heat_assignments_entry_idx on public.heat_assignments (entry_id);

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
create function private.can_manage_round(round uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.can_manage_competition(e.competition_id)
    from public.event_rounds r join public.competition_events e on e.id = r.competition_event_id
    where r.id = round
  ), false);
$$;

revoke all on function private.can_manage_round(uuid) from public;
grant execute on function private.can_manage_round(uuid) to authenticated;

-- The entry must be in the round's event, and a lane must exist in the heat.
create function private.guard_heat_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lane_count smallint;
begin
  if not exists (
    select 1 from public.entries en join public.event_rounds r on r.competition_event_id = en.competition_event_id
    where en.id = new.entry_id and r.id = new.event_round_id
  ) then
    raise exception 'entry_other_event' using errcode = '23514';
  end if;
  select h.lanes into lane_count from public.heats h where h.id = new.heat_id;
  if lane_count is not null and new.position > lane_count then
    raise exception 'no_such_lane' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_heat_assignment() from public;

create trigger heat_assignments_guard
  before insert or update on public.heat_assignments
  for each row execute function private.guard_heat_assignment();

create trigger heat_assignments_set_updated_at before update on public.heat_assignments
  for each row execute function private.set_updated_at();

create trigger heats_audit after insert or update or delete on public.heats
  for each row execute function private.audit_row();
create trigger heat_assignments_audit after insert or update or delete on public.heat_assignments
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Saving and moving. Both run as the caller, so RLS applies to every row they touch.
------------------------------------------------------------------------------------------
-- p_heats: one array per heat, in heat order, of {"entry": uuid, "position": n}. Replaces the round's start list;
-- an empty array clears it. Returns the number of athletes placed.
create function public.save_start_list(p_round uuid, p_lanes integer, p_heats jsonb)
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
    select p_round, heat, (x ->> 'entry')::uuid, (x ->> 'position')::smallint
    from jsonb_array_elements(p_heats -> i) x;
    get diagnostics n = row_count;
    placed := placed + n;
  end loop;

  return placed;
end;
$$;

revoke all on function public.save_start_list(uuid, integer, jsonb) from public, anon;
grant execute on function public.save_start_list(uuid, integer, jsonb) to authenticated;

-- Moves one athlete to a heat and position of the same round. Whoever held that place takes the mover's old one.
create function public.move_start_list_place(p_assignment uuid, p_heat uuid, p_position integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cur record;
  other uuid;
begin
  select a.event_round_id, a.heat_id, a.position into cur from public.heat_assignments a where a.id = p_assignment;
  if not found or not private.can_manage_round(cur.event_round_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select a.id into other from public.heat_assignments a
  where a.heat_id = p_heat and a.position = p_position and a.id <> p_assignment;

  update public.heat_assignments set heat_id = p_heat, position = p_position where id = p_assignment;
  if other is not null then
    update public.heat_assignments set heat_id = cur.heat_id, position = cur.position where id = other;
  end if;
end;
$$;

revoke all on function public.move_start_list_place(uuid, uuid, integer) from public, anon;
grant execute on function public.move_start_list_place(uuid, uuid, integer) to authenticated;

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.heats enable row level security;
alter table public.heat_assignments enable row level security;

revoke all on public.heats, public.heat_assignments from anon, authenticated;

grant select on public.heats, public.heat_assignments to authenticated;
grant insert (event_round_id, number, lanes) on public.heats to authenticated;
grant delete on public.heats to authenticated;
grant insert (event_round_id, heat_id, entry_id, position) on public.heat_assignments to authenticated;
grant update (heat_id, position) on public.heat_assignments to authenticated;
grant delete on public.heat_assignments to authenticated;

create policy "heats: competition managers see them"
  on public.heats for select to authenticated using (private.can_manage_round(event_round_id));
create policy "heats: competition managers add"
  on public.heats for insert to authenticated with check (private.can_manage_round(event_round_id));
create policy "heats: competition managers remove"
  on public.heats for delete to authenticated using (private.can_manage_round(event_round_id));

create policy "heat_assignments: competition managers see them"
  on public.heat_assignments for select to authenticated using (private.can_manage_round(event_round_id));
create policy "heat_assignments: competition managers add"
  on public.heat_assignments for insert to authenticated with check (private.can_manage_round(event_round_id));
create policy "heat_assignments: competition managers move"
  on public.heat_assignments for update to authenticated
  using (private.can_manage_round(event_round_id)) with check (private.can_manage_round(event_round_id));
create policy "heat_assignments: competition managers remove"
  on public.heat_assignments for delete to authenticated using (private.can_manage_round(event_round_id));
