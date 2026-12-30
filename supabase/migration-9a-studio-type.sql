-- Run FIRST, on its own: Supabase > SQL Editor > New query > Run.
-- Adds "studio" as a new kind of spot. (Postgres needs this on its own before the next file can use it.)

alter type public.usage_t add value if not exists 'studio';
