-- Call-room check-in (Roster's "Check-in" switch). competitions.check_in turns it on for a meet; then officials mark
-- each entry present (entries.checked_in_at/by) and the first round is seeded from checked-in entries only (the app
-- filters in start-list-actions.ts). Managers, referees and results officials may check entries in or out.

alter table public.competitions add column check_in boolean not null default false;
grant update (check_in) on public.competitions to authenticated;

alter table public.entries
  add column checked_in_at timestamptz,
  add column checked_in_by uuid;

create function public.set_check_in(p_entry uuid, p_in boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  select en.id, en.competition_id, en.status into e from public.entries en where en.id = p_entry;
  if not found or not (
    private.can_manage_competition(e.competition_id) or exists (
      select 1 from public.role_assignments ra
      where ra.competition_id = e.competition_id and ra.user_id = (select auth.uid()) and ra.role in ('results_official', 'referee')
    )
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_in and e.status = 'scratched' then
    raise exception 'scratched' using errcode = '23514';
  end if;
  update public.entries
    set checked_in_at = case when p_in then coalesce(checked_in_at, now()) end,
        checked_in_by = case when p_in then coalesce(checked_in_by, (select auth.uid())) end
    where id = p_entry;
  return p_in;
end;
$$;

revoke all on function public.set_check_in(uuid, boolean) from public, anon;
grant execute on function public.set_check_in(uuid, boolean) to authenticated;
