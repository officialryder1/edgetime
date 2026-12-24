-- Client request 2026-12-24. Organizers add athletes and read their details, but no longer change or delete them: only
-- EdgeTime's platform admins do. An athlete's club is one of those details, so a club can only be removed while no
-- athlete is in it, and only platform admins rename one.
alter policy "athletes: organizers edit" on public.athletes
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));
alter policy "athletes: organizers edit" on public.athletes rename to "athletes: platform admins edit";

alter policy "athletes: organizers remove" on public.athletes using ((select private.is_platform_admin()));
alter policy "athletes: organizers remove" on public.athletes rename to "athletes: platform admins remove";

alter policy "clubs: organizers edit" on public.clubs
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));
alter policy "clubs: organizers edit" on public.clubs rename to "clubs: platform admins edit";

alter policy "clubs: organizers remove" on public.clubs using (
  (select private.is_platform_admin())
  or (private.can_manage_org_athletes(organization_id) and not exists (select 1 from public.athletes a where a.club_id = clubs.id))
);
alter policy "clubs: organizers remove" on public.clubs rename to "clubs: organizers remove empty ones";
