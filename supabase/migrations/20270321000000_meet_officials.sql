-- A meet manager sees who the officials are. A function, because a rule on profiles would show phone numbers too.
create function public.meet_officials(p_competition uuid)
returns table (id uuid, role public.app_role, user_id uuid, event_ids uuid[], event_groups text[], full_name text)
language sql stable security definer set search_path to '' as $$
  select a.id, a.role, a.user_id, a.event_ids, a.event_groups, p.full_name
  from public.role_assignments a left join public.profiles p on p.id = a.user_id
  where a.competition_id = p_competition and (
    private.can_manage_competition(p_competition) or exists (
      select 1 from public.role_assignments m
      where m.user_id = (select auth.uid()) and m.competition_id = p_competition and m.role = 'competition_manager'
    )
  )
  order by a.created_at;
$$;
revoke all on function public.meet_officials(uuid) from public, anon;
grant execute on function public.meet_officials(uuid) to authenticated;
