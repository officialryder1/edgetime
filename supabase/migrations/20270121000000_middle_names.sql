-- "Ada Grace OKAFOR": a middle name typed with the last name takes only a capital first letter.
-- Must stay equal to listName in lib/athletes.ts.
create function private.list_name(p_first text, p_last text) returns text
language sql immutable set search_path = '' as $$
  select trim(initcap(trim(p_first || ' ' || left(p_last, length(p_last) - length(s.surname)))) || ' ' || upper(s.surname))
  from (select coalesce(substring(p_last from
    '(?i)(?:^|\s)((?:(?:al|bin|da|de|del|della|den|der|di|dos|du|el|ibn|la|le|st|van|von)\s+)*\S+)$'), '') as surname) s
$$;
revoke all on function private.list_name(text, text) from public;

-- Relay runners on the public pages use it. Changes only that expression in the two functions.
do $$
declare
  f text;
  was constant text := 'initcap(m_ath.first_name) || '' '' || upper(m_ath.last_name)';
  def text;
begin
  foreach f in array array['public.public_competition_participants(uuid)', 'public.public_round_heats(uuid)'] loop
    def := pg_get_functiondef(f::regprocedure);
    if strpos(def, was) = 0 then raise exception 'runner names not found in %', f; end if;
    execute replace(def, was, 'private.list_name(m_ath.first_name, m_ath.last_name)');
  end loop;
end $$;
