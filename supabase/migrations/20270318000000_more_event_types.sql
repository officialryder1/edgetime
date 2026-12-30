-- More kinds of competition (client, 30 Dec 2026). Labels and which of them have events yet: PROFILES in lib/competitions.ts.
alter type public.competition_profile add value if not exists 'tryouts';
alter type public.competition_profile add value if not exists 'crossfit';
alter type public.competition_profile add value if not exists 'cycling';
alter type public.competition_profile add value if not exists 'greyhound_racing';
alter type public.competition_profile add value if not exists 'swimming';
alter type public.competition_profile add value if not exists 'rowing';
alter type public.competition_profile add value if not exists 'canoeing';
alter type public.competition_profile add value if not exists 'horse_racing';
