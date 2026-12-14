-- Keep Supabase's "enable RLS on every new public table" event trigger (ensure_rls), but stop
-- anonymous and signed-in API users from calling its SECURITY DEFINER function over /rest/v1/rpc.
-- Event triggers fire regardless of EXECUTE privileges, so the safety net keeps working.
-- Skips projects created without the function; 20261214000100 creates it everywhere.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
