-- Run this whole file once in Supabase: SQL Editor > New query > Run.

create type region_t as enum ('north','east','south','west','central');
create type usage_t  as enum ('practice','filming','both');

-- ───────── Admin profiles (sign-up is open, but posting needs approval) ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'admin' check (role in ('admin','superadmin')),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

create function public.is_approved_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and approved)
$$;

create function public.is_superadmin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and approved and role = 'superadmin')
$$;

-- ───────── Venues ─────────
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  usage_type usage_t not null,
  region region_t not null,
  crowd_level smallint not null check (crowd_level between 1 and 3),
  popularity  smallint not null check (popularity  between 1 and 3),
  description text check (char_length(description) <= 1000),
  best_time text check (char_length(best_time) <= 120),
  image_url text,
  lat double precision not null check (lat between 1.15 and 1.50),
  lng double precision not null check (lng between 103.55 and 104.12),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  last_verified date not null default current_date
);

-- ───────── Labels ─────────
-- category: 'shelter' (pick 1, required) | 'legality' (pick 1, required) | 'feature' (pick any)
create table public.labels (
  id serial primary key,
  name text unique not null,
  category text not null check (category in ('shelter','legality','feature'))
);

create table public.venue_labels (
  venue_id uuid not null references public.venues(id) on delete cascade,
  label_id int  not null references public.labels(id) on delete cascade,
  primary key (venue_id, label_id)
);

insert into public.labels (name, category) values
  ('Sheltered','shelter'), ('Partially sheltered','shelter'), ('Unsheltered','shelter'),
  ('Generally okay','legality'), ('Permission needed','legality'), ('Not allowed','legality'), ('Unverified','legality'),
  ('Mirrors','feature'), ('Power outlet','feature'), ('Night lighting','feature'),
  ('Smooth floor','feature'), ('Toilets nearby','feature'), ('Near MRT','feature'), ('Good for group filming','feature');

-- ───────── Row Level Security ─────────
alter table public.profiles     enable row level security;
alter table public.venues       enable row level security;
alter table public.labels       enable row level security;
alter table public.venue_labels enable row level security;

create policy "profiles readable"           on public.profiles for select using (true);
create policy "superadmin manages profiles" on public.profiles for update using (public.is_superadmin());

create policy "venues readable" on public.venues for select using (true);
create policy "approved admins add venues" on public.venues for insert
  with check (public.is_approved_admin() and created_by = auth.uid());
create policy "owner or superadmin edits venues" on public.venues for update
  using ((created_by = auth.uid() and public.is_approved_admin()) or public.is_superadmin());
create policy "owner or superadmin deletes venues" on public.venues for delete
  using ((created_by = auth.uid() and public.is_approved_admin()) or public.is_superadmin());

create policy "labels readable" on public.labels for select using (true);

create policy "venue_labels readable" on public.venue_labels for select using (true);
create policy "owner adds venue_labels" on public.venue_labels for insert
  with check (exists (select 1 from public.venues v where v.id = venue_id and (v.created_by = auth.uid() or public.is_superadmin())));
create policy "owner removes venue_labels" on public.venue_labels for delete
  using (exists (select 1 from public.venues v where v.id = venue_id and (v.created_by = auth.uid() or public.is_superadmin())));

-- ───────── Image storage (jpg/png only, 2 MB max) ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venue-images', 'venue-images', true, 2097152, array['image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "venue images public read" on storage.objects for select using (bucket_id = 'venue-images');
create policy "approved admins upload images" on storage.objects for insert to authenticated
  with check (bucket_id = 'venue-images' and public.is_approved_admin());
