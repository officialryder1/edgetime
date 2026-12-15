-- Organizer console step 4b: results, corrections and approval.
-- result_revisions: append-only. Every save of an athlete's result in a heat adds a revision; the latest one is the
--   result (view current_results). `mark` is milliseconds for times, centimetres for distances and heights, and
--   points for combined events; it is set only when the status is 'ok'.
-- heats.wind: the heat's wind reading (track events with wind); jumps keep wind on each athlete's result.
-- heat_approvals: a heat's results become official when a referee or manager approves them. With
--   competitions.two_person_approval (the default) nobody may approve a heat in which they entered a current result.
--   Any later change to an official heat needs a reason and withdraws the approval, so it must be approved again.
-- Once a heat has results its start list is locked: no seeding again, moving, adding or taking off.
-- Places, Q/q and the next round's seeding are worked out by the app (lib/results.ts) from current_results.

create type public.result_status as enum ('ok', 'dns', 'dnf', 'dq', 'nm');

alter table public.competitions add column two_person_approval boolean not null default true;
grant update (two_person_approval) on public.competitions to authenticated;

alter table public.heats add column wind numeric(3,1) check (wind between -9.9 and 9.9);

create table public.result_revisions (
  id uuid primary key default gen_random_uuid(),
  event_round_id uuid not null,
  heat_id uuid not null,
  entry_id uuid not null references public.entries (id) on delete restrict,
  revision_no integer not null check (revision_no >= 1),
  status public.result_status not null,
  mark integer check (mark >= 0),
  wind numeric(3,1) check (wind between -9.9 and 9.9),
  note text check (char_length(note) between 1 and 100),
  reason text check (char_length(reason) between 1 and 300),
  -- No foreign key to profiles: the history must outlive accounts.
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint result_revisions_heat_same_round foreign key (event_round_id, heat_id)
    references public.heats (event_round_id, id) on delete restrict,
  constraint result_revisions_mark_only_when_ok check ((status = 'ok') = (mark is not null)),
  constraint result_revisions_unique_no unique (heat_id, entry_id, revision_no)
);

create index result_revisions_round_heat_idx on public.result_revisions (event_round_id, heat_id);
create index result_revisions_entry_idx on public.result_revisions (entry_id);

create table public.heat_approvals (
  id uuid primary key default gen_random_uuid(),
  event_round_id uuid not null,
  heat_id uuid not null,
  approved_by uuid,
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text check (char_length(revoke_reason) between 1 and 320),
  constraint heat_approvals_heat_same_round foreign key (event_round_id, heat_id)
    references public.heats (event_round_id, id) on delete restrict,
  constraint heat_approvals_revoked_with_reason check ((revoked_at is null) = (revoke_reason is null))
);

create unique index heat_approvals_one_active on public.heat_approvals (heat_id) where revoked_at is null;
create index heat_approvals_round_heat_idx on public.heat_approvals (event_round_id, heat_id);

-- The result of each athlete in each heat: their latest revision.
create view public.current_results with (security_invoker = true) as
  select distinct on (heat_id, entry_id)
    id, event_round_id, heat_id, entry_id, revision_no, status, mark, wind, note, reason, created_by, created_at
  from public.result_revisions
  order by heat_id, entry_id, revision_no desc;

------------------------------------------------------------------------------------------
-- Who may do what
------------------------------------------------------------------------------------------
-- Enter and correct results: the competition's managers, results officials and referees.
create function private.can_enter_results(round uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_round(round) or exists (
    select 1
    from public.event_rounds r
    join public.competition_events e on e.id = r.competition_event_id
    join public.role_assignments ra on ra.competition_id = e.competition_id
    where r.id = round and ra.user_id = (select auth.uid()) and ra.role in ('results_official', 'referee')
  );
$$;

-- Approve results: the competition's managers and referees.
create function private.can_approve_results(round uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_round(round) or exists (
    select 1
    from public.event_rounds r
    join public.competition_events e on e.id = r.competition_event_id
    join public.role_assignments ra on ra.competition_id = e.competition_id
    where r.id = round and ra.user_id = (select auth.uid()) and ra.role = 'referee'
  );
$$;

revoke all on function private.can_enter_results(uuid) from public;
revoke all on function private.can_approve_results(uuid) from public;
grant execute on function private.can_enter_results(uuid) to authenticated;
grant execute on function private.can_approve_results(uuid) to authenticated;

------------------------------------------------------------------------------------------
-- Rules
------------------------------------------------------------------------------------------
-- Withdraws a heat's approval because its results changed. Reason comes from the change.
create function private.withdraw_approval(p_heat uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.heat_approvals where heat_id = p_heat and revoked_at is null) then
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'reason_required' using errcode = '23514';
    end if;
    update public.heat_approvals
      set revoke_reason = left('Corrected: ' || btrim(p_reason), 320)
      where heat_id = p_heat and revoked_at is null;
  end if;
end;
$$;

revoke all on function private.withdraw_approval(uuid, text) from public;

-- New revision: the athlete must be on the heat's start list; number, author and time are set here.
create function private.guard_result_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'append_only' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.heat_assignments a where a.heat_id = new.heat_id and a.entry_id = new.entry_id
  ) then
    raise exception 'not_on_start_list' using errcode = '23514';
  end if;
  new.created_by := (select auth.uid());
  new.created_at := now();
  new.revision_no := coalesce((
    select max(r.revision_no) from public.result_revisions r where r.heat_id = new.heat_id and r.entry_id = new.entry_id
  ), 0) + 1;
  perform private.withdraw_approval(new.heat_id, new.reason);
  return new;
end;
$$;

revoke all on function private.guard_result_revision() from public;

create trigger result_revisions_guard
  before insert or update or delete on public.result_revisions
  for each row execute function private.guard_result_revision();

-- Heat wind: a change to an official heat needs the reason passed by save_heat_results.
create function private.guard_heat_wind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wind is distinct from old.wind then
    perform private.withdraw_approval(new.id, current_setting('edgetime.reason', true));
  end if;
  return new;
end;
$$;

revoke all on function private.guard_heat_wind() from public;

create trigger heats_guard_wind
  before update on public.heats
  for each row execute function private.guard_heat_wind();

-- A heat with results keeps its start list.
create function private.guard_heat_with_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'heats' then
    if exists (select 1 from public.result_revisions r where r.heat_id = old.id) then
      raise exception 'has_results' using errcode = '23514';
    end if;
    return old;
  end if;
  if tg_op in ('UPDATE', 'DELETE') and exists (select 1 from public.result_revisions r where r.heat_id = old.heat_id) then
    raise exception 'has_results' using errcode = '23514';
  end if;
  if tg_op in ('INSERT', 'UPDATE') and exists (select 1 from public.result_revisions r where r.heat_id = new.heat_id) then
    raise exception 'has_results' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_heat_with_results() from public;

create trigger heats_keep_results
  before delete on public.heats
  for each row execute function private.guard_heat_with_results();
create trigger heat_assignments_keep_results
  before insert or update or delete on public.heat_assignments
  for each row execute function private.guard_heat_with_results();

-- Approving: every athlete on the start list has a result, and (two-person approval) the approver entered none of them.
-- Withdrawing: only by setting a reason, once; nothing else about an approval ever changes.
create function private.guard_heat_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  two_people boolean;
begin
  if tg_op = 'DELETE' then
    raise exception 'append_only' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if old.revoked_at is not null or new.revoke_reason is null then
      raise exception 'append_only' using errcode = '42501';
    end if;
    new.id := old.id;
    new.event_round_id := old.event_round_id;
    new.heat_id := old.heat_id;
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
    new.revoked_at := now();
    new.revoked_by := (select auth.uid());
    return new;
  end if;

  new.approved_by := (select auth.uid());
  new.approved_at := now();
  new.revoked_at := null;
  new.revoked_by := null;
  new.revoke_reason := null;

  if exists (select 1 from public.heat_approvals a where a.heat_id = new.heat_id and a.revoked_at is null) then
    raise exception 'already_official' using errcode = '23514';
  end if;
  if not exists (select 1 from public.heat_assignments a where a.heat_id = new.heat_id)
    or exists (
      select 1 from public.heat_assignments a
      where a.heat_id = new.heat_id
        and not exists (select 1 from public.result_revisions r where r.heat_id = a.heat_id and r.entry_id = a.entry_id)
    ) then
    raise exception 'results_incomplete' using errcode = '23514';
  end if;

  select c.two_person_approval into two_people
  from public.event_rounds r
  join public.competition_events e on e.id = r.competition_event_id
  join public.competitions c on c.id = e.competition_id
  where r.id = new.event_round_id;

  if two_people and exists (
    select 1 from public.current_results cr where cr.heat_id = new.heat_id and cr.created_by = new.approved_by
  ) then
    raise exception 'same_person' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_heat_approval() from public;

create trigger heat_approvals_guard
  before insert or update or delete on public.heat_approvals
  for each row execute function private.guard_heat_approval();

create trigger result_revisions_audit after insert on public.result_revisions
  for each row execute function private.audit_row();
create trigger heat_approvals_audit after insert or update on public.heat_approvals
  for each row execute function private.audit_row();

------------------------------------------------------------------------------------------
-- Saving a heat's results. Runs as the caller, so RLS applies to every row it touches.
------------------------------------------------------------------------------------------
-- p_results: [{"entry": uuid, "status": "ok"|"dns"|"dnf"|"dq"|"nm", "mark": int|null, "wind": n|null, "note": text|null}].
-- Only results that differ from the current ones are saved. p_reason is needed when the heat is official.
-- Returns the number of changes (results plus the heat wind).
create function public.save_heat_results(p_heat uuid, p_wind numeric, p_results jsonb, p_reason text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  h record;
  x jsonb;
  cur record;
  st public.result_status;
  mk integer;
  wd numeric;
  nt text;
  changed integer := 0;
begin
  select id, event_round_id, wind into h from public.heats where id = p_heat;
  if not found or not private.can_enter_results(h.event_round_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_results is null or jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 99 then
    raise exception 'bad_results' using errcode = '22023';
  end if;
  perform set_config('edgetime.reason', coalesce(p_reason, ''), true);

  if h.wind is distinct from p_wind then
    update public.heats set wind = p_wind where id = p_heat;
    changed := changed + 1;
  end if;

  for x in select value from jsonb_array_elements(p_results) loop
    st := (x ->> 'status')::public.result_status;
    mk := (x ->> 'mark')::integer;
    wd := (x ->> 'wind')::numeric;
    nt := nullif(btrim(x ->> 'note'), '');
    select c.status, c.mark, c.wind, c.note into cur
    from public.current_results c where c.heat_id = p_heat and c.entry_id = (x ->> 'entry')::uuid;
    if not found or cur.status is distinct from st or cur.mark is distinct from mk
      or cur.wind is distinct from wd or cur.note is distinct from nt then
      insert into public.result_revisions (event_round_id, heat_id, entry_id, status, mark, wind, note, reason)
      values (h.event_round_id, p_heat, (x ->> 'entry')::uuid, st, mk, wd, nt, nullif(btrim(p_reason), ''));
      changed := changed + 1;
    end if;
  end loop;

  return changed;
end;
$$;

revoke all on function public.save_heat_results(uuid, numeric, jsonb, text) from public, anon;
grant execute on function public.save_heat_results(uuid, numeric, jsonb, text) to authenticated;

------------------------------------------------------------------------------------------
-- Access
------------------------------------------------------------------------------------------
alter table public.result_revisions enable row level security;
alter table public.heat_approvals enable row level security;

revoke all on public.result_revisions, public.heat_approvals, public.current_results from anon, authenticated;
grant select on public.result_revisions, public.heat_approvals, public.current_results to authenticated;
grant insert (event_round_id, heat_id, entry_id, status, mark, wind, note, reason) on public.result_revisions to authenticated;
grant insert (event_round_id, heat_id) on public.heat_approvals to authenticated;
grant update (revoke_reason) on public.heat_approvals to authenticated;
grant update (wind) on public.heats to authenticated;

-- Results officials and referees work from the start lists, so they see them too.
drop policy "heats: competition managers see them" on public.heats;
drop policy "heat_assignments: competition managers see them" on public.heat_assignments;
create policy "heats: results staff see them"
  on public.heats for select to authenticated using (private.can_enter_results(event_round_id));
create policy "heat_assignments: results staff see them"
  on public.heat_assignments for select to authenticated using (private.can_enter_results(event_round_id));
create policy "heats: results staff set the wind"
  on public.heats for update to authenticated
  using (private.can_enter_results(event_round_id)) with check (private.can_enter_results(event_round_id));

create policy "result_revisions: results staff see them"
  on public.result_revisions for select to authenticated using (private.can_enter_results(event_round_id));
create policy "result_revisions: results staff add them"
  on public.result_revisions for insert to authenticated with check (private.can_enter_results(event_round_id));

create policy "heat_approvals: results staff see them"
  on public.heat_approvals for select to authenticated using (private.can_enter_results(event_round_id));
create policy "heat_approvals: approvers approve"
  on public.heat_approvals for insert to authenticated with check (private.can_approve_results(event_round_id));
create policy "heat_approvals: approvers withdraw"
  on public.heat_approvals for update to authenticated
  using (private.can_approve_results(event_round_id)) with check (private.can_approve_results(event_round_id));
