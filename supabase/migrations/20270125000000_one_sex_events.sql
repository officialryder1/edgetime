-- Client correction 2026-12-24: the decathlon is for men and the heptathlon for women. Mirrors ONE_SEX in lib/events.ts.
-- Checked when an event is added or its event or sex changes, so one added before this rule can still be hidden or removed.
create or replace function private.guard_competition_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.age_group_id is not null and not exists (
    select 1 from public.age_groups g where g.id = new.age_group_id and g.competition_id = new.competition_id
  ) then
    raise exception 'age_group_mismatch' using errcode = '23514';
  end if;
  if new.sex = 'mixed' and not exists (
    select 1 from public.event_definitions d where d.code = new.event_code and d.category = 'relay'
  ) then
    raise exception 'mixed_only_relays' using errcode = '23514';
  end if;
  if ((new.event_code = 'Dec' and new.sex <> 'men') or (new.event_code = 'Hep' and new.sex <> 'women'))
     and (tg_op = 'INSERT' or (new.event_code, new.sex) is distinct from (old.event_code, old.sex)) then
    raise exception 'wrong_sex_for_event' using errcode = '23514';
  end if;
  return new;
end;
$$;
