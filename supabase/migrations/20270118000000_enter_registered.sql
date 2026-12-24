-- Client feedback 2026-12-24: organizers pick people who registered for the meet when they fill an event, not only
-- athletes already on the organization's list.
-- enter_athletes() enters, all or nothing, athletes of the organization (p_athletes), athletes of a coach (p_managed) and
-- account holders (p_accounts). The last two must have a request in this meet that was not declined; they join the
-- organization's list as accepting a request does. A request waiting for this same event is accepted with it.
create function public.enter_athletes(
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
    if not exists (select 1 from public.registrations r
                   where r.competition_id = comp and r.status <> 'declined'
                     and (r.managed_athlete_id = who or who = any(r.team_members))) then
      raise exception 'not_registered' using errcode = '23514';
    end if;
    chosen := chosen || private.registry_athlete(org, null, who);
  end loop;
  foreach who in array coalesce(p_accounts, '{}') loop
    if not exists (select 1 from public.registrations r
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

revoke all on function public.enter_athletes(uuid, uuid[], uuid[], uuid[]) from public, anon;
grant execute on function public.enter_athletes(uuid, uuid[], uuid[], uuid[]) to authenticated;
