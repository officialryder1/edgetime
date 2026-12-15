-- Public results: start lists and results of published competitions, readable without an account.
-- Two read-only functions return exactly what the public may see: the athlete's name, club, country and bib, the
-- heat they are in and their current result. Never date of birth, who entered a result, or reasons for corrections.
-- Visibility follows private.can_view_competition: published (or cancelled) competitions of verified organizations,
-- plus drafts for the organization's own members and managers, so they can preview the public page.
-- Results are shown while provisional; each heat says whether it is provisional, official, or official after a correction.

-- One round: every athlete on the start list, with their current result if there is one.
create function public.public_round_heats(p_round uuid)
returns table (
  heat_id uuid,
  heat_number integer,
  lanes integer,
  heat_wind numeric,
  official boolean,
  corrected boolean,
  official_at timestamptz,
  entry_id uuid,
  "position" integer,
  bib integer,
  first_name text,
  last_name text,
  club text,
  country_code text,
  scratched boolean,
  status public.result_status,
  mark integer,
  wind numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    h.id, h.number, h.lanes, h.wind,
    ap.approved_at is not null,
    exists (select 1 from public.heat_approvals old where old.heat_id = h.id and old.revoked_at is not null),
    ap.approved_at,
    a.entry_id, a.position, b.number,
    ath.first_name, ath.last_name, cl.name, ath.country_code,
    en.status = 'scratched',
    cr.status, cr.mark, cr.wind
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = ce.competition_id and b.athlete_id = ath.id
  left join public.heat_approvals ap on ap.heat_id = h.id and ap.revoked_at is null
  left join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where r.id = p_round and private.can_view_competition(ce.competition_id)
  order by h.number, a.position;
$$;

-- Every round of a competition: how many heats it has, how many have results, and how many are official.
create function public.public_round_progress(p_competition uuid)
returns table (event_round_id uuid, heats integer, started integer, official integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    count(h.id)::integer,
    count(h.id) filter (where exists (select 1 from public.result_revisions rr where rr.heat_id = h.id))::integer,
    count(h.id) filter (where exists (
      select 1 from public.heat_approvals ap where ap.heat_id = h.id and ap.revoked_at is null
    ))::integer
  from public.competition_events ce
  join public.event_rounds r on r.competition_event_id = ce.id
  left join public.heats h on h.event_round_id = r.id
  where ce.competition_id = p_competition and private.can_view_competition(p_competition)
  group by r.id;
$$;

revoke all on function public.public_round_heats(uuid) from public;
revoke all on function public.public_round_progress(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated;
grant execute on function public.public_round_progress(uuid) to anon, authenticated;
