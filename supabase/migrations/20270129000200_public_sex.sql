-- Any race can be mixed now, so the event no longer says whether a name is a woman's or a man's. The public start lists,
-- results and participants return it, to colour each name. Changing what a function returns means making it again.

drop function public.public_competition_participants(uuid);
create function public.public_competition_participants(p_competition uuid)
returns table (entry_id uuid, competition_event_id uuid, athlete_id uuid, first_name text, last_name text, club text, country_code text, bib integer, team_name text, runners text, scratched boolean, sex public.athlete_sex)
language sql stable security definer set search_path = ''
as $$
  select
    en.id, en.competition_event_id, ath.id,
    ath.first_name, ath.last_name, cl.name, ath.country_code, b.number,
    en.team_name,
    (select string_agg(private.list_name(m_ath.first_name, m_ath.last_name), ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched',
    ath.sex
  from public.entries en
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = en.competition_id and b.athlete_id = ath.id
  where en.competition_id = p_competition and private.can_view_event(en.competition_event_id);
$$;
revoke all on function public.public_competition_participants(uuid) from public;
grant execute on function public.public_competition_participants(uuid) to anon, authenticated, service_role;

drop function public.public_round_heats(uuid);
create function public.public_round_heats(p_round uuid)
returns table (heat_id uuid, heat_number integer, lanes integer, heat_wind numeric, official boolean, corrected boolean, official_at timestamptz, entry_id uuid, "position" integer, bib integer, first_name text, last_name text, club text, country_code text, team_name text, runners text, scratched boolean, status public.result_status, mark integer, wind numeric, tiebreak integer[], sex public.athlete_sex)
language sql stable security definer set search_path = ''
as $$
  select
    h.id, h.number, h.lanes, h.wind,
    ap.approved_at is not null,
    exists (select 1 from public.heat_approvals old where old.heat_id = h.id and old.revoked_at is not null),
    ap.approved_at,
    a.entry_id, a.position, b.number,
    ath.first_name, ath.last_name, cl.name, ath.country_code,
    en.team_name,
    (select string_agg(private.list_name(m_ath.first_name, m_ath.last_name), ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched',
    cr.status, cr.mark, cr.wind, cr.tiebreak,
    ath.sex
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = ce.competition_id and b.athlete_id = ath.id
  left join public.heat_approvals ap on ap.heat_id = h.id and ap.revoked_at is null
  left join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where r.id = p_round and private.can_view_event(ce.id)
  order by h.number, a.position;
$$;
revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated, service_role;
