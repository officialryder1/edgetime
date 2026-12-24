-- Create an athlete from the entries search (client, 2026-12-24): when nobody matches, the organizer creates the athlete
-- on their organization's list and enters them, all or nothing. A date of birth is required. athletes.created_by already records who did it;
-- athlete_adders gives that person's name to the meet's staff, who may not read each other's profiles.

create function public.create_entrant(p_event uuid, p_first text, p_last text, p_sex public.athlete_sex,
                                      p_born date, p_country text default null, p_club text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare comp uuid; org uuid; entry_club uuid; directory uuid; athlete uuid;
begin
  select c.id, c.organization_id into comp, org
    from public.competition_events e join public.competitions c on c.id = e.competition_id where e.id = p_event;
  if comp is null or not private.can_manage_competition(comp) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_born is null then raise exception 'date_of_birth_required' using errcode = '23514'; end if;
  if p_born > current_date then raise exception 'born_in_future' using errcode = '23514'; end if;

  if exists (select 1 from public.athletes a where a.organization_id = org and a.date_of_birth = p_born
               and lower(btrim(a.first_name)) = lower(btrim(p_first)) and lower(btrim(a.last_name)) = lower(btrim(p_last))) then
    raise exception 'already_on_your_list' using errcode = '23514';
  end if;
  -- Only for those who can search everyone: nobody else learns who has an account.
  if private.can_find_athletes(comp) and exists (
       select 1 from (select first_name, last_name, date_of_birth from public.athlete_profiles
                      union all select first_name, last_name, date_of_birth from public.managed_athletes) x
       where x.date_of_birth = p_born and lower(btrim(x.first_name)) = lower(btrim(p_first)) and lower(btrim(x.last_name)) = lower(btrim(p_last))) then
    raise exception 'already_on_edgetime' using errcode = '23514';
  end if;

  directory := private.directory_club(p_club);
  if directory is not null then
    insert into public.clubs (organization_id, name, country_code)
      select org, d.name, o.country_code from public.club_directory d, public.organizations o where d.id = directory and o.id = org
      on conflict do nothing;
    select c.id into entry_club from public.clubs c where c.organization_id = org and c.directory_id = directory;
  end if;

  insert into public.athletes (organization_id, first_name, last_name, sex, date_of_birth, country_code, club_id, created_by)
    values (org, btrim(p_first), btrim(p_last), p_sex, p_born, p_country, entry_club, (select auth.uid()))
    returning id into athlete;
  perform public.enter_athletes(p_event, array[athlete]);
  return athlete;
end;
$$;

-- {athlete id: name of whoever added them} for athletes created by hand or from a file, not those with an account or a
-- coach. One value, so the API's 1000-row limit does not cut it. Managers see their whole list, other staff who is entered.
create function public.athlete_adders(p_competition uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(a.id, p.full_name), '{}')
  from public.competitions c
  join public.athletes a on a.organization_id = c.organization_id and a.user_id is null and a.managed_athlete_id is null
  join public.profiles p on p.id = a.created_by and btrim(p.full_name) <> ''
  where c.id = p_competition and private.is_competition_staff(c.id)
    and (private.can_manage_competition(c.id)
         or exists (select 1 from public.entries e where e.competition_id = c.id and e.athlete_id = a.id))
$$;

revoke all on function public.create_entrant(uuid, text, text, public.athlete_sex, date, text, text), public.athlete_adders(uuid) from public, anon;
grant execute on function public.create_entrant(uuid, text, text, public.athlete_sex, date, text, text), public.athlete_adders(uuid) to authenticated;
