-- A heat with its own start time moves with its round, by the same amount. A round without a time has no heat times:
-- the sum is null then, and the heat shows the round's time again. In the database, so copying a setup does it too.
create function private.heats_follow_round() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  update public.heats set starts_at = starts_at + (new.starts_at - old.starts_at)
    where event_round_id = new.id and starts_at is not null;
  return null;
end;
$$;
revoke all on function private.heats_follow_round() from public;

create trigger event_rounds_move_heats after update of starts_at on public.event_rounds
  for each row when (new.starts_at is distinct from old.starts_at) execute function private.heats_follow_round();
