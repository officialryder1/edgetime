-- Creating a club from the entries page (client, 2026-12-28): full name, short name, country, town or city.
-- A function, because a meet's managers may enter athletes without managing the organization's own lists (as create_entrant).
alter table public.clubs add column city text check (char_length(city) between 1 and 100);

-- Adds the club to the organization's list and to the shared one. Returns the shared list's spelling, which create_entrant
-- takes. A club the organization has already keeps its details.
create function public.create_club(p_competition uuid, p_name text, p_country text, p_short text default null, p_city text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare org uuid; directory uuid;
begin
  if p_competition is null or not private.can_manage_competition(p_competition) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if private.club_key(p_name) = 'unattached' then raise exception 'unattached_is_no_club' using errcode = '23514'; end if;
  directory := private.directory_club(p_name);
  if directory is null then raise exception 'name_required' using errcode = '23514'; end if;
  select c.organization_id into org from public.competitions c where c.id = p_competition;
  insert into public.clubs (organization_id, name, short_name, country_code, city)
    select org, d.name, nullif(btrim(p_short), ''), p_country, nullif(btrim(p_city), '') from public.club_directory d where d.id = directory
    on conflict do nothing;
  return (select d.name from public.club_directory d where d.id = directory);
end;
$$;
revoke all on function public.create_club(uuid, text, text, text, text) from public, anon;
grant execute on function public.create_club(uuid, text, text, text, text) to authenticated;
