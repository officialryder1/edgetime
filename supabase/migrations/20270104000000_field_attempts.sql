-- Field events attempt by attempt.
-- field_attempts: horizontal events (jumps, throws) keep up to 6 attempts per athlete (a mark, a foul or a pass);
--   vertical events (high jump, pole vault) keep one cell per athlete per bar height (o, xo, xxo, xxx, x, xx, -, x-, xx-).
-- heats.bar_heights: the bar heights of a vertical-event heat, in cm, in the order set by the officials.
-- result_revisions.tiebreak: how ties on the mark are broken, worked out by the app from the attempts and saved with
--   the result. Horizontal: the athlete's other marks, best first (higher is better). Vertical: failures at the best
--   height, then total failures (lower is better). current_results, public_round_heats and competition_scoring carry it.
-- save_field_attempts replaces one athlete's attempts in a heat and saves their best as their result in one step, so
--   approvals, places, scoring and the public board keep working from result_revisions. Changing attempts of an
--   official heat needs a reason and withdraws the approval, like any other correction.

alter table public.heats add column bar_heights integer[]
  check (cardinality(bar_heights) between 1 and 60 and 0 < all (bar_heights) and 1000 > all (bar_heights));
grant update (bar_heights) on public.heats to authenticated;

alter table public.result_revisions add column tiebreak integer[] check (cardinality(tiebreak) <= 6);
grant insert (tiebreak) on public.result_revisions to authenticated;

create or replace view public.current_results with (security_invoker = true) as
  select distinct on (heat_id, entry_id)
    id, event_round_id, heat_id, entry_id, revision_no, status, mark, wind, note, reason, created_by, created_at, tiebreak
  from public.result_revisions
  order by heat_id, entry_id, revision_no desc;

create table public.field_attempts (
  id uuid primary key default gen_random_uuid(),
  event_round_id uuid not null,
  heat_id uuid not null,
  entry_id uuid not null references public.entries (id) on delete cascade,
  attempt_no smallint check (attempt_no between 1 and 6),
  height integer check (height between 1 and 999),
  outcome text not null,
  mark integer check (mark >= 0),
  wind numeric(3,1) check (wind between -9.9 and 9.9),
  created_at timestamptz not null default now(),
  constraint field_attempts_heat_same_round foreign key (event_round_id, heat_id)
    references public.heats (event_round_id, id) on delete cascade,
  constraint field_attempts_shape check (
    (attempt_no is not null and height is null and outcome in ('mark', 'foul', 'pass')
      and (outcome = 'mark') = (mark is not null) and (outcome = 'mark' or wind is null))
    or (height is not null and attempt_no is null and outcome ~ '^(o|xo|xxo|xxx|x|xx|-|x-|xx-)$'
      and mark is null and wind is null)),
  constraint field_attempts_unique_attempt unique (heat_id, entry_id, attempt_no),
  constraint field_attempts_unique_height unique (heat_id, entry_id, height)
);

create index field_attempts_round_heat_idx on public.field_attempts (event_round_id, heat_id);
create index field_attempts_entry_idx on public.field_attempts (entry_id);

create trigger field_attempts_audit after insert or update or delete on public.field_attempts
  for each row execute function private.audit_row();

-- Changing attempts of an official heat withdraws its approval; the reason comes from save_field_attempts.
create function private.guard_field_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.withdraw_approval(coalesce(new.heat_id, old.heat_id), current_setting('edgetime.reason', true));
  return coalesce(new, old);
end;
$$;
revoke all on function private.guard_field_attempt() from public;
create trigger field_attempts_guard before insert or delete on public.field_attempts
  for each row execute function private.guard_field_attempt();

alter table public.field_attempts enable row level security;
revoke all on public.field_attempts from anon, authenticated;
grant select, delete on public.field_attempts to authenticated;
grant insert (event_round_id, heat_id, entry_id, attempt_no, height, outcome, mark, wind) on public.field_attempts to authenticated;
create policy "field_attempts: results staff see them"
  on public.field_attempts for select to authenticated using (private.can_enter_results(event_round_id));
create policy "field_attempts: results staff add them"
  on public.field_attempts for insert to authenticated with check (private.can_enter_results(event_round_id));
create policy "field_attempts: results staff remove them"
  on public.field_attempts for delete to authenticated using (private.can_enter_results(event_round_id));

-- save_heat_results now also saves the tie-break key (same signature; a changed key is a new revision).
create or replace function public.save_heat_results(p_heat uuid, p_wind numeric, p_results jsonb, p_reason text)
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
  tb integer[];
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
    tb := case when jsonb_typeof(x -> 'tiebreak') = 'array'
      then (select array_agg(v::integer order by o) from jsonb_array_elements_text(x -> 'tiebreak') with ordinality t(v, o))
    end;
    select c.status, c.mark, c.wind, c.note, c.tiebreak into cur
    from public.current_results c where c.heat_id = p_heat and c.entry_id = (x ->> 'entry')::uuid;
    if not found or cur.status is distinct from st or cur.mark is distinct from mk
      or cur.wind is distinct from wd or cur.note is distinct from nt or cur.tiebreak is distinct from tb then
      insert into public.result_revisions (event_round_id, heat_id, entry_id, status, mark, wind, note, reason, tiebreak)
      values (h.event_round_id, p_heat, (x ->> 'entry')::uuid, st, mk, wd, nt, nullif(btrim(p_reason), ''), tb);
      changed := changed + 1;
    end if;
  end loop;

  return changed;
end;
$$;

-- One athlete's attempts in a heat, replaced as a whole, plus their result (null leaves the result as it is).
create function public.save_field_attempts(p_heat uuid, p_entry uuid, p_attempts jsonb, p_result jsonb, p_reason text)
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
begin
  select id, event_round_id, wind into h from public.heats where id = p_heat;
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

  if p_result is not null then
    changed := changed + public.save_heat_results(p_heat, h.wind, jsonb_build_array(p_result || jsonb_build_object('entry', p_entry)), p_reason);
  end if;
  return changed;
end;
$$;

revoke all on function public.save_field_attempts(uuid, uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.save_field_attempts(uuid, uuid, jsonb, jsonb, text) to authenticated;

-- Public: a round's attempts, for events the visitor may see.
create function public.public_field_attempts(p_round uuid)
returns table (heat_id uuid, entry_id uuid, attempt_no smallint, height integer, outcome text, mark integer, wind numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select f.heat_id, f.entry_id, f.attempt_no, f.height, f.outcome, f.mark, f.wind
  from public.field_attempts f
  join public.event_rounds r on r.id = f.event_round_id
  where f.event_round_id = p_round and private.can_view_event(r.competition_event_id)
  order by f.heat_id, f.entry_id, f.attempt_no, f.height;
$$;

revoke all on function public.public_field_attempts(uuid) from public;
grant execute on function public.public_field_attempts(uuid) to anon, authenticated;

-- public_round_heats and competition_scoring gain the tie-break key (bodies otherwise as in 20261231000000).
drop function public.public_round_heats(uuid);
create function public.public_round_heats(p_round uuid)
returns table (heat_id uuid, heat_number integer, lanes integer, heat_wind numeric, official boolean, corrected boolean,
  official_at timestamptz, entry_id uuid, "position" integer, bib integer, first_name text, last_name text, club text,
  country_code text, team_name text, runners text, scratched boolean, status public.result_status, mark integer, wind numeric,
  tiebreak integer[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.id, h.number, h.lanes, h.wind,
    ap.approved_at is not null,
    exists (select 1 from public.heat_approvals old where old.heat_id = h.id and old.revoked_at is not null),
    ap.approved_at,
    a.entry_id, a.position, b.number,
    ath.first_name, ath.last_name, cl.name, ath.country_code,
    en.team_name,
    (select string_agg(m_ath.first_name || ' ' || m_ath.last_name, ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched',
    cr.status, cr.mark, cr.wind, cr.tiebreak
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = ce.competition_id and b.athlete_id = ath.id
  left join public.heat_approvals ap on ap.heat_id = h.id and ap.revoked_at is null
  left join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where r.id = p_round and private.can_view_event(ce.id)
  order by h.number, a.position;
$$;
revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated;

drop function public.competition_scoring(uuid);
create function public.competition_scoring(p_competition uuid)
returns table (round_id uuid, event_code text, event_name text, sex public.event_sex, age_group text, age_group_order smallint,
  result_type public.result_type, relay boolean, entry_id uuid, athlete_id uuid, first_name text, last_name text,
  country_code text, club text, team_name text, status public.result_status, mark integer, tiebreak integer[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, d.code, d.name, ce.sex, g.name, g.sort_order, d.result_type, d.category = 'relay',
    en.id, ath.id, ath.first_name, ath.last_name, ath.country_code,
    case when d.category = 'relay' then (
      select min(c2.name)
      from public.relay_members m
      join public.athletes a2 on a2.id = m.athlete_id
      left join public.clubs c2 on c2.id = a2.club_id
      where m.entry_id = en.id and m.leg <= 4
      having count(distinct a2.club_id) = 1 and bool_and(a2.club_id is not null)
    ) else cl.name end,
    en.team_name, cr.status, cr.mark, cr.tiebreak
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.event_definitions d on d.code = ce.event_code
  left join public.age_groups g on g.id = ce.age_group_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where ce.competition_id = p_competition
    and r.kind = 'final'
    and en.status <> 'scratched'
    and private.can_view_event(ce.id)
    and not exists (
      select 1 from public.heats h2
      where h2.event_round_id = r.id
        and not exists (select 1 from public.heat_approvals ap where ap.heat_id = h2.id and ap.revoked_at is null)
    );
$$;
revoke all on function public.competition_scoring(uuid) from public;
grant execute on function public.competition_scoring(uuid) to anon, authenticated;
