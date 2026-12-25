-- The kinds the client's team uses. The older ones (federation, sports_council, university) stay for organizations
-- that have them, but are no longer offered.
alter type public.organization_kind add value if not exists 'open_meet';
alter type public.organization_kind add value if not exists 'state';
alter type public.organization_kind add value if not exists 'regional';
alter type public.organization_kind add value if not exists 'national';
alter type public.organization_kind add value if not exists 'international';
