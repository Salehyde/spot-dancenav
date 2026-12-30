-- Run once in Supabase: SQL Editor > New query > Run.
-- (Needs migration-6 to have been run first, for clean_display_name.)
-- Lets a signed-in person rename themselves. Members can't edit the profiles table directly,
-- so this one function does it safely: it cleans the name and only ever changes the caller's own row.

create or replace function public.update_my_display_name(new_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  cleaned text := public.clean_display_name(new_name);
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if char_length(cleaned) < 2 then raise exception 'Use 2 to 40 characters for your name'; end if;
  update public.profiles set display_name = cleaned where id = auth.uid();
  return cleaned;
end $$;

revoke execute on function public.update_my_display_name(text) from public, anon;
grant execute on function public.update_my_display_name(text) to authenticated;
