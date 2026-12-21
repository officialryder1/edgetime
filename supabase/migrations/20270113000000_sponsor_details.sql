-- Sponsor details for the public Sponsor tab (owner: sponsors get emphasis, as in Roster): a write-up by the organizer,
-- the sponsor's email and phone, and links to its Facebook, X, Instagram and LinkedIn pages. Name, website and logo
-- already exist (20270101000000_competition_extras, 20270109000000_meet_page_extras). Checks match the meet's own
-- about/contact columns; each social link must be an https address on its own platform.

alter table public.competitions
  add column sponsor_about text check (char_length(sponsor_about) between 1 and 2000),
  add column sponsor_email text check (char_length(sponsor_email) <= 254 and sponsor_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  add column sponsor_phone text check (char_length(sponsor_phone) <= 30 and sponsor_phone ~ '^\+?[0-9 ()-]{6,30}$'),
  add column sponsor_facebook text check (char_length(sponsor_facebook) <= 300 and sponsor_facebook ~* '^https://([a-z0-9-]+\.)?(facebook\.com|fb\.com)/\S+$'),
  add column sponsor_x text check (char_length(sponsor_x) <= 300 and sponsor_x ~* '^https://(www\.)?(x\.com|twitter\.com)/\S+$'),
  add column sponsor_instagram text check (char_length(sponsor_instagram) <= 300 and sponsor_instagram ~* '^https://(www\.)?instagram\.com/\S+$'),
  add column sponsor_linkedin text check (char_length(sponsor_linkedin) <= 300 and sponsor_linkedin ~* '^https://([a-z0-9-]+\.)?linkedin\.com/\S+$');

grant insert (sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin),
  update (sponsor_about, sponsor_email, sponsor_phone, sponsor_facebook, sponsor_x, sponsor_instagram, sponsor_linkedin)
  on public.competitions to authenticated;
