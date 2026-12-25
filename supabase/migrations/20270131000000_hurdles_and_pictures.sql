-- Client feedback 2026-12-24. An event's own hurdle height, for meets that differ from the standard table in
-- lib/hurdles.ts, and a profile picture required before an account's athlete details are saved.

------------------------------------------------------------------------------------------
-- Hurdle height, in centimetres. Null = the standard height for the gender and age group
------------------------------------------------------------------------------------------
alter table public.competition_events add column hurdle_cm numeric(4, 1) check (hurdle_cm between 30 and 110);
grant update (hurdle_cm) on public.competition_events to authenticated;

do $do$
declare
  def text := pg_get_functiondef('public.copy_competition_setup(uuid, uuid)'::regprocedure);
  spot text := 'update public.competition_events n set hidden = true from _ev v where n.id = v.new_id and v.hidden;';
begin
  if position(spot in def) = 0 then raise exception 'copy_competition_setup is not the version this migration expects'; end if;
  execute replace(def, spot, spot || '
  update public.competition_events n set hurdle_cm = o.hurdle_cm
    from _ev v join public.competition_events o on o.id = v.old_id where n.id = v.new_id and o.hurdle_cm is not null;');
end;
$do$;

------------------------------------------------------------------------------------------
-- Signing up: the picture comes first. Profiles that already exist keep working without one
------------------------------------------------------------------------------------------
create function private.require_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Someone else's profile is refused by row-level security, and the SQL console has no signed-in user.
  if new.user_id = (select auth.uid())
     and not exists (select 1 from storage.objects o where o.bucket_id = 'profile-photos' and o.name = new.user_id::text) then
    raise exception 'photo_required' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.require_photo() from public;

create trigger athlete_profiles_require_photo
  before insert on public.athlete_profiles
  for each row execute function private.require_photo();
