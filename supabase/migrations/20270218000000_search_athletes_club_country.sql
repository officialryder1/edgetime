-- Client video 2026-12-26: the athlete search on Entries narrows by club and by country, alone or together.
-- A chosen club is enough to search without a name, as typing the club already was. A country alone is not: that would
-- list everyone. Same function as 20270120000000 with two optional arguments, so it is dropped and made again.
drop function public.search_athletes(uuid, text);
create function public.search_athletes(p_event uuid, p_search text, p_club text default null, p_country text default null)
returns table (value text, first_name text, last_name text, sex public.athlete_sex, birth_year integer, club text, country_code text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  comp uuid;
  org uuid;
  words text[] := regexp_split_to_array(lower(btrim(coalesce(p_search, ''))), '\s+');
begin
  select c.id, c.organization_id into comp, org
    from public.competition_events e join public.competitions c on c.id = e.competition_id where e.id = p_event;
  if comp is null or not private.can_find_athletes(comp) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_search, ''))) < 2 and nullif(btrim(p_club), '') is null then return; end if;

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
      and (nullif(btrim(p_club), '') is null or lower(btrim(x.c)) = lower(btrim(p_club)))
      and (nullif(p_country, '') is null or x.country = p_country)
      and private.entry_problem(p_event, x.s, x.born) is null
    order by lower(x.first), lower(x.last), x.born, x.o
  ) f
  order by lower(f.last), lower(f.first) limit case when nullif(btrim(p_club), '') is null then 20 else 100 end;
end;
$$;
revoke all on function public.search_athletes(uuid, text, text, text) from public, anon;
grant execute on function public.search_athletes(uuid, text, text, text) to authenticated;
