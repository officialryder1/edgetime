-- Asking to enter a relay team without picking a meet team failed ("record t is not assigned yet"): the runner check
-- reads the meet team's gender even when there is none.
do $do$
declare
  def text := pg_get_functiondef('public.register_relay_team(uuid, uuid, text, uuid[], uuid)'::regprocedure);
  spot text := '  if p_meet_team is not null then';
begin
  if position(spot in def) = 0 then raise exception 'register_relay_team is not the version this migration expects'; end if;
  execute replace(def, spot, '  select null::public.event_sex as sex into t;
' || spot);
end;
$do$;
