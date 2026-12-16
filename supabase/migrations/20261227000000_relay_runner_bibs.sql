-- Bib allocation also numbers relay runners (legs and reserves) who have no individual entry in the competition.
-- Same signature and checks as 20261216000000_athletes_entries; only the 'who needs a bib' test changes.
create or replace function public.allocate_bibs(p_competition uuid, p_start integer, p_order text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  added integer;
begin
  if not private.can_manage_competition(p_competition) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_start is null or p_start < 1 or p_start > 99999 then
    raise exception 'bad_start' using errcode = '22023';
  end if;
  if p_order is null or p_order not in ('name', 'club') then
    raise exception 'bad_order' using errcode = '22023';
  end if;

  with todo as (
    select a.id,
      row_number() over (
        order by
          case when p_order = 'club' then cl.id is null end,  -- athletes without a club last
          case when p_order = 'club' then cl.name end,
          a.last_name, a.first_name, a.id
      ) as rn
    from public.athletes a
    left join public.clubs cl on cl.id = a.club_id
    where (exists (select 1 from public.entries e where e.competition_id = p_competition and e.athlete_id = a.id)
        or exists (select 1 from public.relay_members rm join public.entries e on e.id = rm.entry_id
                   where e.competition_id = p_competition and rm.athlete_id = a.id))
      and not exists (select 1 from public.bibs b where b.competition_id = p_competition and b.athlete_id = a.id)
  ),
  free as (
    select s as num, row_number() over (order by s) as rn
    from generate_series(p_start, 99999) s
    where not exists (select 1 from public.bibs b where b.competition_id = p_competition and b.number = s)
  )
  insert into public.bibs (competition_id, athlete_id, number)
  select p_competition, t.id, f.num from todo t join free f on f.rn = t.rn;

  get diagnostics added = row_count;
  return added;
end;
$$;

revoke all on function public.allocate_bibs(uuid, integer, text) from public, anon;
grant execute on function public.allocate_bibs(uuid, integer, text) to authenticated;
