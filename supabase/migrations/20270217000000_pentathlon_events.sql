-- Client video 2026-12-26: a pentathlon opens into its five events, with times and points, like the heptathlon.
-- Constants from the IAAF Scoring Tables for Combined Events (indoor). The men's list is the client's: World Athletics'
-- own ends with 1000m (0.08713, 305.5, 1.85) and has no men's 800m table, so the men's 800m scores with the women's.
insert into private.combined_parts
  select code, x.sex::public.event_sex, x.part, case when x.part = 5 and code = 'Pensh' then '800msh' else x.part_code end, x.a, x.b, x.c
  from (values
    ('men', 1, '60mH', 20.5173, 15.5, 1.92),
    ('men', 2, 'HJ', 0.8465, 75, 1.42),
    ('men', 3, 'SP', 51.39, 1.5, 1.05),
    ('men', 4, 'LJ', 0.14354, 220, 1.4),
    ('men', 5, '800m', 0.11193, 254, 1.88),
    ('women', 1, '60mH', 20.0479, 17, 1.835),
    ('women', 2, 'HJ', 1.84523, 75, 1.348),
    ('women', 3, 'SP', 56.0211, 1.5, 1.05),
    ('women', 4, 'LJ', 0.188807, 210, 1.41),
    ('women', 5, '800m', 0.11193, 254, 1.88)
  ) x (sex, part, part_code, a, b, c)
  cross join unnest(array['Pen', 'Pensh']) code;

-- Pentathlons made before this, unless they already have a start list: those keep their typed totals.
insert into public.event_rounds (competition_event_id, kind, part, part_code)
  select e.id, 'part', p.part, p.part_code
  from public.competition_events e
  join private.combined_parts p on p.event_code = e.event_code and p.sex = e.sex
  where e.event_code in ('Pen', 'Pensh') and not exists (
    select 1 from public.event_rounds r join public.heats h on h.event_round_id = r.id where r.competition_event_id = e.id
  );
