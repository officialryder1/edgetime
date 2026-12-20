-- Age-group rule per meet (Roster's age-group rules): the date an athlete's age is counted on.
--   year_end   31 December of the meet's year (World Athletics; the only rule before this migration)
--   first_day  the meet's first day, in the meet's time zone (follows the meet if its dates move)
--   date       a date the organizer picks (age_date), e.g. a school cut-off
-- Age is whole years completed on that date; on 31 December that equals meet year minus birth year, as before.

alter table public.competitions
  add column age_counted text not null default 'year_end' check (age_counted in ('year_end', 'first_day', 'date')),
  add column age_date date,
  add constraint competitions_age_date check ((age_counted = 'date') = (age_date is not null));
grant insert (age_counted, age_date), update (age_counted, age_date) on public.competitions to authenticated;

-- The date ages are counted on for a meet.
create function private.age_date(p_rule text, p_date date, p_starts_at timestamptz, p_timezone text)
returns date
language sql
immutable
set search_path = ''
as $$
  select case p_rule
    when 'first_day' then (p_starts_at at time zone p_timezone)::date
    when 'date' then p_date
    else make_date(extract(year from (p_starts_at at time zone p_timezone))::integer, 12, 31)
  end;
$$;

revoke all on function private.age_date(text, date, timestamptz, text) from public;

-- Same as before except the age line: whole years on the meet's age date.
create or replace function private.entry_problem(p_event uuid, p_sex public.athlete_sex, p_dob date, p_as_member boolean default false)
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
         private.age_date(c.age_counted, c.age_date, c.starts_at, c.timezone) as on_date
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
    age := extract(year from age(ev.on_date, p_dob))::integer;
    if (ev.min_age is not null and age < ev.min_age) or (ev.max_age is not null and age > ev.max_age) then
      return 'outside_age_group';
    end if;
  end if;
  return null;
end;
$$;

revoke all on function private.entry_problem(uuid, public.athlete_sex, date, boolean) from public;

drop function private.age_on_31_december(date, integer);
