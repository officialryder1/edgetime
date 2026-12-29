-- 40 yards belongs with the test events, after Standing start 40m (client, 2026-12-29). No meet uses it yet.
update public.event_definitions set category = 'test', sort_order = 2675 where code = '40yd';
