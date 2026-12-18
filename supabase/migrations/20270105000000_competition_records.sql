-- Records a meet's results are measured against (Roster's "Initial records"): world, African, national,
-- championship and meet records per event of the competition (event, sex and age group are the event's own).
-- The app flags a result that breaks or equals one (lib/records.ts); wind-aided marks never count.
-- Anyone who may see the event may see its records; the meet's managers keep them.

create table public.competition_records (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null,
  competition_event_id uuid not null,
  kind text not null check (kind in ('WR', 'AR', 'NR', 'CR', 'MR')),
  mark integer not null check (mark > 0),
  holder text check (char_length(holder) between 1 and 120),
  year smallint check (year between 1900 and 2100),
  created_at timestamptz not null default now(),
  constraint competition_records_event foreign key (competition_id, competition_event_id)
    references public.competition_events (competition_id, id) on delete cascade,
  constraint competition_records_one_per_kind unique (competition_event_id, kind)
);

create index competition_records_competition_idx on public.competition_records (competition_id);

create trigger competition_records_audit after insert or update or delete on public.competition_records
  for each row execute function private.audit_row();

alter table public.competition_records enable row level security;
revoke all on public.competition_records from anon, authenticated;
grant select on public.competition_records to anon, authenticated;
grant insert (competition_id, competition_event_id, kind, mark, holder, year) on public.competition_records to authenticated;
grant update (mark, holder, year) on public.competition_records to authenticated;
grant delete on public.competition_records to authenticated;

create policy "competition_records: whoever sees the event sees them"
  on public.competition_records for select to anon, authenticated using (private.can_view_event(competition_event_id));
create policy "competition_records: managers add them"
  on public.competition_records for insert to authenticated with check (private.can_manage_competition(competition_id));
create policy "competition_records: managers change them"
  on public.competition_records for update to authenticated
  using (private.can_manage_competition(competition_id)) with check (private.can_manage_competition(competition_id));
create policy "competition_records: managers remove them"
  on public.competition_records for delete to authenticated using (private.can_manage_competition(competition_id));
