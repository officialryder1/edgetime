-- The client chose the official men's pentathlon (2026-12-26): 60m hurdles, long jump, shot put, high jump, 1000m, with
-- the official 1000m table. The women's already is the official one.
update private.combined_parts p set part_code = case when x.part = 5 and p.event_code = 'Pensh' then '1000msh' else x.part_code end, a = x.a, b = x.b, c = x.c
  from (values (2, 'LJ', 0.14354, 220, 1.4), (4, 'HJ', 0.8465, 75, 1.42), (5, '1000m', 0.08713, 305.5, 1.85)) x (part, part_code, a, b, c)
  where p.event_code in ('Pen', 'Pensh') and p.sex = 'men' and p.part = x.part;

-- Men's pentathlons made before this, unless one of their events already has a start list.
update public.event_rounds r set part_code = p.part_code
  from public.competition_events e join private.combined_parts p on p.event_code = e.event_code and p.sex = e.sex
  where r.competition_event_id = e.id and r.part = p.part and r.part_code <> p.part_code
    and e.event_code in ('Pen', 'Pensh') and e.sex = 'men' and not exists (
      select 1 from public.event_rounds o join public.heats h on h.event_round_id = o.id where o.competition_event_id = e.id
    );
