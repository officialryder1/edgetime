-- Each heat of a meet with its time and how far it has got, so the public list can show the heats one by one (client).
create function public.public_heats(p_competition uuid)
returns table (event_round_id uuid, "number" integer, starts_at timestamptz, started boolean, official boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select h.event_round_id, h.number, h.starts_at,
    exists (select 1 from public.current_results cr where cr.heat_id = h.id),
    exists (select 1 from public.heat_approvals ap where ap.heat_id = h.id and ap.revoked_at is null)
  from public.competition_events ce
  join public.event_rounds r on r.competition_event_id = ce.id
  join public.heats h on h.event_round_id = r.id
  where ce.competition_id = p_competition and private.can_view_event(ce.id)
  order by h.event_round_id, h.number;
$$;
revoke all on function public.public_heats(uuid) from public;
grant execute on function public.public_heats(uuid) to anon, authenticated;
