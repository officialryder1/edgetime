-- Two more boxes beside a result, as in Roster: who goes through chosen by hand, and the reaction time.
-- advance: 'Q' or 'q' through by hand, '-' not through, null worked out from the results. reaction: milliseconds.
-- Kept apart from result_revisions: they are not part of the mark, and the start list of the next round, the public
-- board and the results page all read them the same way. A finished heat is locked, as its results are.
create table public.result_extras (
  event_round_id uuid not null,
  heat_id uuid not null,
  entry_id uuid not null references public.entries (id) on delete cascade,
  advance text check (advance in ('Q', 'q', '-')),
  reaction smallint check (reaction between -999 and 5000),
  primary key (heat_id, entry_id),
  constraint result_extras_heat_same_round foreign key (event_round_id, heat_id)
    references public.heats (event_round_id, id) on delete cascade
);
create index result_extras_round_heat_idx on public.result_extras (event_round_id, heat_id);
create index result_extras_entry_idx on public.result_extras (entry_id);

create trigger result_extras_audit after insert or update on public.result_extras
  for each row execute function private.audit_row();

create function private.guard_result_extra()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.heat_assignments a where a.heat_id = new.heat_id and a.entry_id = new.entry_id) then
    raise exception 'not_on_start_list' using errcode = '23514';
  end if;
  if exists (select 1 from public.heat_approvals p where p.heat_id = new.heat_id and p.revoked_at is null) then
    raise exception 'reason_required' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_result_extra() from public;
create trigger result_extras_guard before insert or update on public.result_extras
  for each row execute function private.guard_result_extra();

alter table public.result_extras enable row level security;
revoke all on public.result_extras from anon, authenticated;
grant select on public.result_extras to authenticated;
grant insert (event_round_id, heat_id, entry_id, advance, reaction), update (event_round_id, heat_id, entry_id, advance, reaction)
  on public.result_extras to authenticated;
create policy "result_extras: results staff see them"
  on public.result_extras for select to authenticated using (private.can_enter_results(event_round_id));
create policy "result_extras: results staff add them"
  on public.result_extras for insert to authenticated with check (private.can_enter_results(event_round_id));
create policy "result_extras: results staff change them"
  on public.result_extras for update to authenticated
  using (private.can_enter_results(event_round_id)) with check (private.can_enter_results(event_round_id));

drop function public.public_round_heats(uuid);
create function public.public_round_heats(p_round uuid)
returns table (heat_id uuid, heat_number integer, lanes integer, heat_wind numeric, official boolean, corrected boolean, official_at timestamptz, entry_id uuid, "position" integer, bib integer, first_name text, last_name text, club text, country_code text, team_name text, runners text, scratched boolean, status public.result_status, mark integer, wind numeric, tiebreak integer[], sex public.athlete_sex, heat_starts_at timestamptz, advance text, reaction smallint)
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
    ath.sex,
    h.starts_at,
    x.advance, x.reaction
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
  left join public.result_extras x on x.heat_id = h.id and x.entry_id = a.entry_id
  where r.id = p_round and private.can_view_event(ce.id)
  order by h.number, a.position;
$$;
revoke all on function public.public_round_heats(uuid) from public;
grant execute on function public.public_round_heats(uuid) to anon, authenticated, service_role;
