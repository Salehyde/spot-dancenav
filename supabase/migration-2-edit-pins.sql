-- Run once in Supabase: SQL Editor > New query > Run.
-- Lets any approved admin edit pins, and records who edited and when.

alter table public.venues
  add column updated_by uuid references public.profiles(id),
  add column updated_at timestamptz;

-- Fills in "edited by / at" on the server so it can't be faked,
-- and stops anyone from changing who originally posted a pin.
create function public.venues_set_audit() returns trigger
language plpgsql as $$
begin
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

create trigger venues_audit
  before update on public.venues
  for each row execute function public.venues_set_audit();

-- Any approved admin can edit (delete stays owner/superadmin only)
drop policy "owner or superadmin edits venues" on public.venues;
create policy "approved admins edit venues" on public.venues for update
  using (public.is_approved_admin()) with check (public.is_approved_admin());

-- Label changes follow the same rule
drop policy "owner adds venue_labels" on public.venue_labels;
drop policy "owner removes venue_labels" on public.venue_labels;
create policy "approved admins add venue_labels" on public.venue_labels for insert
  with check (public.is_approved_admin());
create policy "approved admins remove venue_labels" on public.venue_labels for delete
  using (public.is_approved_admin());
