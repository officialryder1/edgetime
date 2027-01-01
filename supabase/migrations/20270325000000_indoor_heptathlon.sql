-- The men's short track heptathlon opens into its seven events and adds up its points, like the decathlon (client, 1 Jan
-- 2027). Order and constants from the IAAF Scoring Tables for Combined Events, 2001 edition, reprinted 2016 (indoor).
insert into private.combined_parts values
  ('Hepsh', 'men', 1, '60m', 58.015, 11.5, 1.81),
  ('Hepsh', 'men', 2, 'LJ', 0.14354, 220, 1.4),
  ('Hepsh', 'men', 3, 'SP', 51.39, 1.5, 1.05),
  ('Hepsh', 'men', 4, 'HJ', 0.8465, 75, 1.42),
  ('Hepsh', 'men', 5, '60mH', 20.5173, 15.5, 1.92),
  ('Hepsh', 'men', 6, 'PV', 0.2797, 100, 1.35),
  ('Hepsh', 'men', 7, '1000msh', 0.08713, 305.5, 1.85);

-- Those made before this, unless they already have a start list: those keep their typed totals.
insert into public.event_rounds (competition_event_id, kind, part, part_code)
  select e.id, 'part', p.part, p.part_code
  from public.competition_events e
  join private.combined_parts p on p.event_code = e.event_code and p.sex = e.sex
  where e.event_code = 'Hepsh' and not exists (
    select 1 from public.event_rounds r join public.heats h on h.event_round_id = r.id where r.competition_event_id = e.id
  );
