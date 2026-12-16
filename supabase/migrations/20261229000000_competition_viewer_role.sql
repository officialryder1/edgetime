-- Read-only access to one competition ("Read" on Roster). Its own migration: a new enum value
-- cannot be used in the same transaction that adds it, and 20261229000100 uses it.
alter type public.app_role add value if not exists 'competition_viewer';
