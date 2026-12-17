-- Team and individual scoring. Each competition has a points table for places in a final (the organizer picks a
-- preset; empty = no scoring). Standings are worked out in the app (lib/scoring.ts) from the rows this function
-- returns: every result of every final whose heats are all official.

alter table public.competitions
  add column scoring_points smallint[] not null default '{8,7,6,5,4,3,2,1}'
  constraint competitions_scoring_points check (
    cardinality(scoring_points) <= 12 and 1 <= all (scoring_points) and 99 >= all (scoring_points)
  );
grant update (scoring_points) on public.competitions to authenticated;

-- One row per entry in an official final. Relays: club is the runners' club when all four share one, else null.
-- Scratched entries and results not yet official are left out. Visible to whoever may view the competition.
create function public.competition_scoring(p_competition uuid)
returns table (
  round_id uuid,
  event_code text,
  event_name text,
  sex public.event_sex,
  age_group text,
  age_group_order smallint,
  result_type public.result_type,
  relay boolean,
  entry_id uuid,
  athlete_id uuid,
  first_name text,
  last_name text,
  country_code text,
  club text,
  team_name text,
  status public.result_status,
  mark integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, d.code, d.name, ce.sex, g.name, g.sort_order, d.result_type, d.category = 'relay',
    en.id, ath.id, ath.first_name, ath.last_name, ath.country_code,
    case when d.category = 'relay' then (
      select min(c2.name)
      from public.relay_members m
      join public.athletes a2 on a2.id = m.athlete_id
      left join public.clubs c2 on c2.id = a2.club_id
      where m.entry_id = en.id and m.leg <= 4
      having count(distinct a2.club_id) = 1 and bool_and(a2.club_id is not null)
    ) else cl.name end,
    en.team_name, cr.status, cr.mark
  from public.event_rounds r
  join public.competition_events ce on ce.id = r.competition_event_id
  join public.event_definitions d on d.code = ce.event_code
  left join public.age_groups g on g.id = ce.age_group_id
  join public.heats h on h.event_round_id = r.id
  join public.heat_assignments a on a.heat_id = h.id
  join public.entries en on en.id = a.entry_id
  left join public.athletes ath on ath.id = en.athlete_id
  left join public.clubs cl on cl.id = ath.club_id
  join public.current_results cr on cr.heat_id = h.id and cr.entry_id = a.entry_id
  where ce.competition_id = p_competition
    and r.kind = 'final'
    and en.status <> 'scratched'
    and private.can_view_competition(p_competition)
    and not exists (
      select 1 from public.heats h2
      where h2.event_round_id = r.id
        and not exists (select 1 from public.heat_approvals ap where ap.heat_id = h2.id and ap.revoked_at is null)
    );
$$;

revoke all on function public.competition_scoring(uuid) from public;
grant execute on function public.competition_scoring(uuid) to anon, authenticated;
