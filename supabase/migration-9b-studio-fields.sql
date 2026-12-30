-- Run SECOND, in a new query, after migration-9a has finished.
-- Adds the price and link fields for rental studios, and makes crowd level optional for them.

alter table public.venues add column price_note text
  check (char_length(price_note) <= 120);
alter table public.venues add column studio_url text
  check (char_length(studio_url) <= 300 and studio_url ~* '^https?://');

-- Studios are booked rather than crowded, so crowd level is only required for the other kinds of spot
alter table public.venues alter column crowd_level drop not null;
alter table public.venues add constraint venues_crowd_needed
  check (usage_type::text = 'studio' or crowd_level is not null);

-- Price and link belong to studios only
alter table public.venues add constraint venues_studio_fields_only
  check (usage_type::text = 'studio' or (price_note is null and studio_url is null));
