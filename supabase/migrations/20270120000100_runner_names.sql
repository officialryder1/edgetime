-- Relay runners on the public pages read "Ada OKAFOR", like every other name (listName in lib/athletes.ts).
-- Changes only that expression in the two functions, so the rest of them and their grants stay as they are.
do $$
declare
  f text;
  was constant text := 'string_agg(m_ath.first_name || '' '' || m_ath.last_name,';
  def text;
begin
  foreach f in array array['public.public_competition_participants(uuid)', 'public.public_round_heats(uuid)'] loop
    def := pg_get_functiondef(f::regprocedure);
    if strpos(def, was) = 0 then raise exception 'runner names not found in %', f; end if;
    execute replace(def, was, 'string_agg(initcap(m_ath.first_name) || '' '' || upper(m_ath.last_name),');
  end loop;
end $$;
