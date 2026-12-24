-- Client feedback 2026-12-24: organizers search every athlete registered on EdgeTime and add them to an event, also those
-- who did not register for the meet.
-- Only managers of a verified organization's meets can (anyone may sign up an organization, and many athletes are
-- minors). The search needs 2 letters, gives 20 people at most, and returns the year of birth, never contact details.

create function private.can_find_athletes(p_competition uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.can_manage_competition(p_competition) and exists (
    select 1 from public.competitions c join public.organizations o on o.id = c.organization_id
    where c.id = p_competition and o.verified_at is not null)
$$;
revoke all on function private.can_find_athletes(uuid) from public;

-- People with their own account or on a coach's list who can enter this event and are not on the organization's list.
-- `value` is managed:<id> or account:<id>, as the entry form sends it.
-- shortcut: reads every athlete per search, add a trigram index when there are tens of thousands.
create function public.search_athletes(p_event uuid, p_search text)
returns table (value text, first_name text, last_name text, sex public.athlete_sex, birth_year integer, club text, country_code text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  comp uuid;
  org uuid;
  words text[] := regexp_split_to_array(lower(btrim(p_search)), '\s+');
begin
  select c.id, c.organization_id into comp, org
    from public.competition_events e join public.competitions c on c.id = e.competition_id where e.id = p_event;
  if comp is null or not private.can_find_athletes(comp) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_search, ''))) < 2 then return; end if;

  return query
  select f.v, f.first, f.last, f.s, extract(year from f.born)::integer, f.c, f.country from (
    -- Someone with an account who is also on a coach's list is one person.
    select distinct on (lower(x.first), lower(x.last), x.born) x.* from (
      select 'account:' || p.user_id as v, btrim(p.first_name) as first, btrim(p.last_name) as last, p.sex as s,
             p.date_of_birth as born, p.club as c, p.country_code as country, 1 as o,
             exists (select 1 from public.athletes a where a.organization_id = org and a.user_id = p.user_id) as listed
        from public.athlete_profiles p
      union all
      select 'managed:' || m.id, btrim(m.first_name), btrim(m.last_name), m.sex, m.date_of_birth, m.club, m.country_code, 2,
             exists (select 1 from public.athletes a where a.organization_id = org and a.managed_athlete_id = m.id)
        from public.managed_athletes m
    ) x
    where not x.listed
      and not exists (select 1 from public.athletes a where a.organization_id = org and a.date_of_birth = x.born
                        and lower(btrim(a.first_name)) = lower(x.first) and lower(btrim(a.last_name)) = lower(x.last))
      and (select bool_and(strpos(lower(concat_ws(' ', x.first, x.last, x.c)), w) > 0) from unnest(words) w)
      and private.entry_problem(p_event, x.s, x.born) is null
    order by lower(x.first), lower(x.last), x.born, x.o
  ) f
  order by lower(f.last), lower(f.first) limit 20;
end;
$$;
revoke all on function public.search_athletes(uuid, text) from public, anon;
grant execute on function public.search_athletes(uuid, text) to authenticated;

-- As before (20270118000000_enter_registered), but a verified organization can also enter people without a request.
create or replace function public.enter_athletes(
  p_event uuid, p_athletes uuid[] default '{}', p_managed uuid[] default '{}', p_accounts uuid[] default '{}'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  comp uuid;
  org uuid;
  who uuid;
  chosen uuid[] := coalesce(p_athletes, '{}');
  added integer;
begin
  select c.id, c.organization_id into comp, org
    from public.competition_events e join public.competitions c on c.id = e.competition_id where e.id = p_event;
  if comp is null or not private.can_manage_competition(comp) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  foreach who in array coalesce(p_managed, '{}') loop
    if not exists (select 1 from public.managed_athletes m where m.id = who)
       or not private.can_find_athletes(comp) and not exists (
         select 1 from public.registrations r
         where r.competition_id = comp and r.status <> 'declined'
           and (r.managed_athlete_id = who or who = any(r.team_members))) then
      raise exception 'not_registered' using errcode = '23514';
    end if;
    chosen := chosen || private.registry_athlete(org, null, who);
  end loop;
  foreach who in array coalesce(p_accounts, '{}') loop
    if not exists (select 1 from public.athlete_profiles p where p.user_id = who)
       or not private.can_find_athletes(comp) and not exists (
         select 1 from public.registrations r
         where r.competition_id = comp and r.status <> 'declined'
           and r.user_id = who and r.managed_athlete_id is null and r.team_name is null) then
      raise exception 'not_registered' using errcode = '23514';
    end if;
    chosen := chosen || private.registry_athlete(org, who, null);
  end loop;

  -- guard_entry checks each athlete's organization, gender and age group.
  insert into public.entries (competition_id, competition_event_id, athlete_id, created_by)
    select distinct comp, p_event, a, (select auth.uid()) from unnest(chosen) a;
  get diagnostics added = row_count;

  perform public.decide_registration(r.id, true)
    from public.registrations r
    join public.athletes a on a.organization_id = org and a.id = any(chosen)
      and case when r.managed_athlete_id is null then a.user_id = r.user_id else a.managed_athlete_id = r.managed_athlete_id end
    where r.competition_event_id = p_event and r.status = 'pending' and r.team_name is null;
  return added;
end;
$$;
