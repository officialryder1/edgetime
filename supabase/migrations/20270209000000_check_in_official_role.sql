-- Client request 2026-12-25: a person who only handles check-in. Its own migration: a new enum value cannot be used in
-- the same transaction that adds it, and 20270209000100 uses it.
alter type public.app_role add value if not exists 'check_in_official';
