-- Register an athlete from the entries page without entering them in an event (client, 2026-12-28).
-- The checks and the insert move out of create_entrant into register_athlete; create_entrant now registers, then enters.
create function public.register_athlete(p_competition uuid, p_first text, p_last text, p_sex public.athlete_sex,
                                        p_born date, p_country text default null, p_club text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare org uuid; entry_club uuid; directory uuid; athlete uuid;
begin
  if p_competition is null or not private.can_manage_competition(p_competition) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select c.organization_id into org from public.competitions c where c.id = p_competition;
  if p_born is null then raise exception 'date_of_birth_required' using errcode = '23514'; end if;
  if p_born > current_date then raise exception 'born_in_future' using errcode = '23514'; end if;

  if exists (select 1 from public.athletes a where a.organization_id = org and a.date_of_birth = p_born
               and lower(btrim(a.first_name)) = lower(btrim(p_first)) and lower(btrim(a.last_name)) = lower(btrim(p_last))) then
    raise exception 'already_on_your_list' using errcode = '23514';
  end if;
  -- Only for those who can search everyone: nobody else learns who has an account.
  if private.can_find_athletes(p_competition) and exists (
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
  return athlete;
end;
$$;
revoke all on function public.register_athlete(uuid, text, text, public.athlete_sex, date, text, text) from public, anon;
grant execute on function public.register_athlete(uuid, text, text, public.athlete_sex, date, text, text) to authenticated;

create or replace function public.create_entrant(p_event uuid, p_first text, p_last text, p_sex public.athlete_sex,
                                      p_born date, p_country text default null, p_club text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare athlete uuid;
begin
  athlete := public.register_athlete((select e.competition_id from public.competition_events e where e.id = p_event),
                                     p_first, p_last, p_sex, p_born, p_country, p_club);
  perform public.enter_athletes(p_event, array[athlete]);
  return athlete;
end;
$$;
