-- A meet's managers email the people who registered on the public site: the athlete, or the coach who registered them.
-- The app sends through Resend; the database picks the addresses, keeps a record of each message and limits them,
-- because the same Resend account carries the sign-up and password emails.
create table public.competition_emails (
  id uuid primary key,
  competition_id uuid not null references public.competitions (id) on delete cascade,
  audience text not null check (audience in ('all', 'accepted')),
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  recipients integer not null,
  sent integer, -- null until the app reports back
  sent_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index competition_emails_competition_idx on public.competition_emails (competition_id, created_at desc);
create index competition_emails_sent_by_idx on public.competition_emails (sent_by);
alter table public.competition_emails enable row level security;
revoke all on public.competition_emails from anon, authenticated;
grant select on public.competition_emails to authenticated;
create policy "competition_emails: managers read them" on public.competition_emails
  for select to authenticated using (competition_id in (select private.managed_competitions()));

-- One row per account. "all" leaves out those who were declined; "accepted" needs an entry that still stands.
create function private.registered_accounts(p_competition uuid, p_audience text) returns setof uuid
language sql stable security definer set search_path to '' as $$
  select distinct r.user_id
  from public.registrations r
  join auth.users u on u.id = r.user_id and u.email_confirmed_at is not null and u.email <> ''
  left join public.entries e on e.id = r.entry_id
  where r.competition_id = p_competition
    and case p_audience when 'all' then r.status <> 'declined' else r.status = 'accepted' and e.status = 'entered' end;
$$;
revoke all on function private.registered_accounts(uuid, text) from public;

create function public.competition_email_counts(p_competition uuid) returns table (everyone integer, accepted integer)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.can_manage_competition(p_competition) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select (select count(*)::integer from private.registered_accounts(p_competition, 'all')),
                      (select count(*)::integer from private.registered_accounts(p_competition, 'accepted'));
end;
$$;
revoke all on function public.competition_email_counts(uuid) from public, anon;
grant execute on function public.competition_email_counts(uuid) to authenticated;

-- shortcut: Resend's free plan sends 100 a day for everything, so meets together get 70 and sign-up and password emails
-- keep the rest. Raise this number when the plan is upgraded.
create function private.meet_emails_per_day() returns integer language sql immutable set search_path to '' as $$ select 70 $$;
revoke all on function private.meet_emails_per_day() from public;

-- Records the message and returns its addresses. p_id comes from the form, so pressing Send twice sends once.
create function public.start_competition_email(p_id uuid, p_competition uuid, p_audience text, p_subject text, p_body text)
returns text[]
language plpgsql security definer set search_path to '' as $$
declare v_to text[];
begin
  if not private.can_manage_competition(p_competition) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('meet-emails', 0));
  if exists (select 1 from public.competition_emails where id = p_id) then
    raise exception 'already_sent' using errcode = '23514';
  end if;
  if (select count(*) from public.competition_emails where competition_id = p_competition and sent is distinct from 0 and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'too_many_emails' using errcode = '23514';
  end if;
  select array_agg(u.email::text order by u.id) into v_to
  from private.registered_accounts(p_competition, p_audience) a(id) join auth.users u on u.id = a.id;
  if v_to is null then
    raise exception 'nobody' using errcode = '23514';
  end if;
  if cardinality(v_to) + (select coalesce(sum(coalesce(sent, recipients)), 0) from public.competition_emails where created_at > now() - interval '24 hours')
     > private.meet_emails_per_day() then
    raise exception 'daily_limit' using errcode = '23514';
  end if;
  insert into public.competition_emails (id, competition_id, audience, subject, body, recipients, sent_by)
  values (p_id, p_competition, p_audience, btrim(p_subject), btrim(p_body), cardinality(v_to), (select auth.uid()));
  return v_to;
end;
$$;
revoke all on function public.start_competition_email(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.start_competition_email(uuid, uuid, text, text, text) to authenticated;

-- How many the email service took. Only the sender, and only once.
create function public.finish_competition_email(p_id uuid, p_sent integer) returns void
language sql security definer set search_path to '' as $$
  update public.competition_emails set sent = least(greatest(p_sent, 0), recipients)
  where id = p_id and sent is null and sent_by = (select auth.uid());
$$;
revoke all on function public.finish_competition_email(uuid, integer) from public, anon;
grant execute on function public.finish_competition_email(uuid, integer) to authenticated;
