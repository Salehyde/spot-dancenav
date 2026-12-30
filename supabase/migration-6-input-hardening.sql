-- Run once in Supabase: SQL Editor > New query > Run.
-- Cleans display names on the server, so a name can never carry markup or odd characters
-- even if someone bypasses the website and calls the sign-up service directly.

create or replace function public.clean_display_name(raw text) returns text
language sql immutable set search_path = public as $$
  select left(btrim(regexp_replace(coalesce(raw, ''), '[<>{}`$;"\\/[:cntrl:]]', '', 'g')), 40)
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(public.clean_display_name(new.raw_user_meta_data->>'display_name'), ''),
      nullif(public.clean_display_name(new.raw_user_meta_data->>'full_name'), ''),
      nullif(public.clean_display_name(new.raw_user_meta_data->>'name'), ''),
      nullif(public.clean_display_name(split_part(new.email, '@', 1)), ''),
      'Member'
    )
  );
  return new;
end $$;

-- Tidy any existing names that contain disallowed characters (clean names are left alone)
update public.profiles
   set display_name = coalesce(nullif(public.clean_display_name(display_name), ''), 'Member')
 where display_name is distinct from public.clean_display_name(display_name);
