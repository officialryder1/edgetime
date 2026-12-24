-- Two more kinds of event: hill (fell) races and test events (flying sprints, standing jumps). On their own because
-- Postgres cannot use a new enum value in the transaction that adds it.
alter type public.event_category add value if not exists 'fell' after 'trail';
alter type public.event_category add value if not exists 'test';
