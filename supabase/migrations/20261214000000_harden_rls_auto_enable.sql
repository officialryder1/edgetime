-- Keep Supabase's "enable RLS on every new public table" event trigger (ensure_rls), but stop
-- anonymous and signed-in API users from calling its SECURITY DEFINER function over /rest/v1/rpc.
-- Event triggers fire regardless of EXECUTE privileges, so the safety net keeps working.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
