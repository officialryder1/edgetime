-- Timing numbers: FinishLynx (and similar systems) know a race by event number, round number and heat number, and
-- the results they send back carry the same three numbers. Each competition event therefore gets a permanent whole
-- number, assigned when it is created and never reused within the competition, so files exchanged during a meet keep
-- pointing at the same race even if events are added or removed. Round numbers follow the round kind (lib/timing.ts)
-- and heat numbers are heats.number, so neither needs storing.

create table private.timing_counters (
  competition_id uuid primary key references public.competitions (id) on delete cascade,
  last_number integer not null check (last_number >= 0)
);

alter table public.competition_events add column timing_number integer check (timing_number between 1 and 9999);

-- Existing events, numbered in the order they were created.
with numbered as (
  select id, row_number() over (partition by competition_id order by created_at, id) as n
  from public.competition_events
)
update public.competition_events e set timing_number = numbered.n from numbered where numbered.id = e.id;

insert into private.timing_counters (competition_id, last_number)
select competition_id, max(timing_number) from public.competition_events group by competition_id;

alter table public.competition_events alter column timing_number set not null;
alter table public.competition_events add constraint competition_events_timing_number_unique unique (competition_id, timing_number);

-- New events take the next number. The counter row is locked by the update, so concurrent inserts wait in turn.
create function private.assign_timing_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  insert into private.timing_counters (competition_id, last_number) values (new.competition_id, 0)
    on conflict (competition_id) do nothing;
  update private.timing_counters set last_number = last_number + 1
    where competition_id = new.competition_id
    returning last_number into n;
  new.timing_number := n;
  return new;
end;
$$;

revoke all on function private.assign_timing_number() from public;

create trigger competition_events_timing_number
  before insert on public.competition_events
  for each row execute function private.assign_timing_number();

-- The number never changes once given.
create function private.keep_timing_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.timing_number := old.timing_number;
  return new;
end;
$$;

revoke all on function private.keep_timing_number() from public;

create trigger competition_events_keep_timing_number
  before update on public.competition_events
  for each row execute function private.keep_timing_number();
