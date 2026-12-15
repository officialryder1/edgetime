-- Relay teams.
-- A team is an entry in a relay event: entries.team_name instead of entries.athlete_id. Heats, lanes, results and
-- approvals already work per entry, so they carry teams unchanged.
-- relay_members: the team's athletes, legs 1 to 4 in running order and 5 to 6 as reserves. Each member must fit the
-- event (sex, age group), belong to the competition's organization and run for one team per event; a mixed relay
-- has at most two women and two men among its four legs.
-- public_round_heats now returns teams too: team_name and the four runners.

------------------------------------------------------------------------------------------
-- Teams as entries
------------------------------------------------------------------------------------------
alter table public.entries alter column athlete_id drop not null;
alter table public.entries
  add column team_name text check (team_name is null or char_length(btrim(team_name)) between 1 and 60);
alter table public.entries
  add constraint entries_athlete_or_team check ((athlete_id is null) <> (team_name is null));
create unique index entries_team_unique on public.entries (competition_event_id, lower(btrim(team_name)))
  where team_name is not null;

grant insert (team_name), update (team_name) on public.entries to authenticated;

------------------------------------------------------------------------------------------
-- Eligibility, shared by entries, registration and relay members
------------------------------------------------------------------------------------------
drop function private.entry_problem(uuid, public.athlete_sex, date);

-- Why an athlete may not take part in an event, or null. p_as_member: as a relay team member, not a single entry.
create function private.entry_problem(p_event uuid, p_sex public.athlete_sex, p_dob date, p_as_member boolean default false)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ev record;
  age integer;
begin
  select e.sex, d.category, g.min_age, g.max_age, e.age_group_id,
         extract(year from (c.starts_at at time zone c.timezone))::integer as year
    into ev
    from public.competition_events e
    join public.event_definitions d on d.code = e.event_code
    join public.competitions c on c.id = e.competition_id
    left join public.age_groups g on g.id = e.age_group_id
    where e.id = p_event;

  if (ev.category = 'relay') <> p_as_member then
    return case when p_as_member then 'members_only_in_relays' else 'relays_need_teams' end;
  end if;
  if (ev.sex = 'women' and p_sex <> 'female') or (ev.sex = 'men' and p_sex <> 'male') then
    return 'wrong_sex_for_event';
  end if;
  if ev.age_group_id is not null and (ev.min_age is not null or ev.max_age is not null) then
    if p_dob is null then return 'date_of_birth_required'; end if;
    age := private.age_on_31_december(p_dob, ev.year);
    if (ev.min_age is not null and age < ev.min_age) or (ev.max_age is not null and age > ev.max_age) then
      return 'outside_age_group';
    end if;
  end if;
  return null;
end;
$$;

revoke all on function private.entry_problem(uuid, public.athlete_sex, date, boolean) from public;

-- An entry is one eligible athlete, or a team in a relay event.
create or replace function private.guard_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  problem text;
begin
  if new.athlete_id is null then
    if not exists (
      select 1 from public.competition_events e join public.event_definitions d on d.code = e.event_code
      where e.id = new.competition_event_id and d.category = 'relay'
    ) then
      raise exception 'teams_only_in_relays' using errcode = '23514';
    end if;
    return new;
  end if;
  select ath.organization_id, ath.sex, ath.date_of_birth into a from public.athletes ath where ath.id = new.athlete_id;
  if a.organization_id is distinct from (select c.organization_id from public.competitions c where c.id = new.competition_id) then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;
  problem := private.entry_problem(new.competition_event_id, a.sex, a.date_of_birth);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  return new;
end;
$$;

------------------------------------------------------------------------------------------
-- Team members
------------------------------------------------------------------------------------------
create table public.relay_members (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete restrict,
  leg smallint not null check (leg between 1 and 6),
  created_at timestamptz not null default now(),
  constraint relay_members_one_per_leg unique (entry_id, leg),
  constraint relay_members_once_per_team unique (entry_id, athlete_id)
);
create index relay_members_athlete_idx on public.relay_members (athlete_id);

create function private.guard_relay_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  en record;
  a record;
  problem text;
begin
  select e.competition_id, e.competition_event_id, e.team_name, c.organization_id, ce.sex as event_sex
    into en
    from public.entries e
    join public.competitions c on c.id = e.competition_id
    join public.competition_events ce on ce.id = e.competition_event_id
    where e.id = new.entry_id;
  if en.team_name is null then
    raise exception 'not_a_team' using errcode = '23514';
  end if;
  select ath.organization_id, ath.sex, ath.date_of_birth into a from public.athletes ath where ath.id = new.athlete_id;
  if a.organization_id is distinct from en.organization_id then
    raise exception 'athlete_other_organization' using errcode = '23514';
  end if;
  problem := private.entry_problem(en.competition_event_id, a.sex, a.date_of_birth, true);
  if problem is not null then
    raise exception '%', problem using errcode = '23514';
  end if;
  -- shortcut: checked row by row, so two managers saving rival teams at the same instant could both pass; rare.
  if exists (
    select 1 from public.relay_members m join public.entries e on e.id = m.entry_id
    where m.athlete_id = new.athlete_id and m.id <> new.id
      and e.competition_event_id = en.competition_event_id and e.id <> new.entry_id
  ) then
    raise exception 'already_in_another_team' using errcode = '23514';
  end if;
  if en.event_sex = 'mixed' and new.leg <= 4 and (
    select count(*) from public.relay_members m join public.athletes ath on ath.id = m.athlete_id
    where m.entry_id = new.entry_id and m.leg <= 4 and m.id <> new.id and ath.sex = a.sex
  ) >= 2 then
    raise exception 'mixed_two_each' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_relay_member() from public;

create trigger relay_members_guard
  before insert or update on public.relay_members
  for each row execute function private.guard_relay_member();
create trigger relay_members_audit after insert or update or delete on public.relay_members
  for each row execute function private.audit_row();

alter table public.relay_members enable row level security;
revoke all on public.relay_members from anon, authenticated;
grant select, delete on public.relay_members to authenticated;
grant insert (entry_id, athlete_id, leg) on public.relay_members to authenticated;

create policy "relay_members: competition managers see them"
  on public.relay_members for select to authenticated
  using (exists (select 1 from public.entries e where e.id = entry_id and private.can_manage_competition(e.competition_id)));
create policy "relay_members: competition managers add"
  on public.relay_members for insert to authenticated
  with check (exists (select 1 from public.entries e where e.id = entry_id and private.can_manage_competition(e.competition_id)));
create policy "relay_members: competition managers remove"
  on public.relay_members for delete to authenticated
  using (exists (select 1 from public.entries e where e.id = entry_id and private.can_manage_competition(e.competition_id)));

-- Replaces a team's members in one go: p_athletes[1..4] run legs 1 to 4, [5..6] are reserves, null leaves a leg empty.
-- SECURITY INVOKER: the policies and the guard above decide.
create function public.save_relay_members(p_entry uuid, p_athletes uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  i integer;
begin
  if coalesce(cardinality(p_athletes), 0) > 6 then
    raise exception 'too_many_members' using errcode = '23514';
  end if;
  if not exists (select 1 from public.entries e where e.id = p_entry and e.team_name is not null) then
    raise exception 'not_a_team' using errcode = '23514';
  end if;
  delete from public.relay_members where entry_id = p_entry;
  for i in 1 .. coalesce(cardinality(p_athletes), 0) loop
    if p_athletes[i] is not null then
      insert into public.relay_members (entry_id, athlete_id, leg) values (p_entry, p_athletes[i], i);
    end if;
  end loop;
end;
$$;

revoke all on function public.save_relay_members(uuid, uuid[]) from public, anon;
grant execute on function public.save_relay_members(uuid, uuid[]) to authenticated;

------------------------------------------------------------------------------------------
-- Public results: teams with their four runners
------------------------------------------------------------------------------------------
drop function public.public_round_heats(uuid);

create function public.public_round_heats(p_round uuid)
returns table (
  heat_id uuid,
  heat_number integer,
  lanes integer,
  heat_wind numeric,
  official boolean,
  corrected boolean,
  official_at timestamptz,
  entry_id uuid,
  "position" integer,
  bib integer,
  first_name text,
  last_name text,
  club text,
  country_code text,
  team_name text,
  runners text,
  scratched boolean,
  status public.result_status,
  mark integer,
  wind numeric
)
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
    cr.status, cr.mark, cr.wind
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
  where r.id = p_round and private.can_view_competition(ce.competition_id)
  order by h.number, a.position;
$$;

revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated;
