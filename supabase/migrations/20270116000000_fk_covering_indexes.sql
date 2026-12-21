-- Covering indexes for the four composite foreign keys the Supabase linter flagged (unindexed_foreign_keys).
-- Each key is (competition_id, X) and the linter only counts an index with those columns in that order.
-- The existing single-column indexes on X stay for lookups by X alone.
create index team_members_competition_team_idx on public.team_members (competition_id, team_id);
create index registrations_competition_meet_team_idx on public.registrations (competition_id, meet_team_id);
create index registrations_competition_event_idx on public.registrations (competition_id, competition_event_id);
create index competition_records_competition_event_idx on public.competition_records (competition_id, competition_event_id);
