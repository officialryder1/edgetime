-- Saves a heat's results and leaves its wind alone. The app sent back the wind it had read a moment before, which undid a
-- reading typed in between. The lock keeps the wind still until the results are in; others may save results meanwhile.
create function public.save_heat_marks(p_heat uuid, p_results jsonb, p_reason text) returns integer
language plpgsql set search_path to '' as $$
declare
  w numeric;
begin
  select wind into w from public.heats where id = p_heat for share;
  return public.save_heat_results(p_heat, w, p_results, p_reason);
end;
$$;
revoke all on function public.save_heat_marks(uuid, jsonb, text) from public, anon;
grant execute on function public.save_heat_marks(uuid, jsonb, text) to authenticated, service_role;
