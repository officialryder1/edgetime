-- The public Participants tab: who is entered in a competition, as the start lists will show them.
-- Same visibility and the same columns as public_round_heats (name, club, country, bib, team and runners);
-- never date of birth, contact details or requests that are still waiting.

create function public.public_competition_participants(p_competition uuid)
returns table (
  entry_id uuid,
  competition_event_id uuid,
  athlete_id uuid,
  first_name text,
  last_name text,
  club text,
  country_code text,
  bib integer,
  team_name text,
  runners text,
  scratched boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    en.id, en.competition_event_id, ath.id,
    ath.first_name, ath.last_name, cl.name, ath.country_code, b.number,
    en.team_name,
    (select string_agg(m_ath.first_name || ' ' || m_ath.last_name, ', ' order by m.leg)
       from public.relay_members m join public.athletes m_ath on m_ath.id = m.athlete_id
       where m.entry_id = en.id and m.leg <= 4),
    en.status = 'scratched'
  from public.entries en
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  left join public.bibs b on b.competition_id = en.competition_id and b.athlete_id = ath.id
  where en.competition_id = p_competition and private.can_view_competition(p_competition);
$$;

revoke all on function public.public_competition_participants(uuid) from public;
grant execute on function public.public_competition_participants(uuid) to anon, authenticated;
