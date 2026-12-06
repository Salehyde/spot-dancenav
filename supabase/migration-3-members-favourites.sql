-- Run once in Supabase: SQL Editor > New query > Run.
-- Adds member accounts, owner-managed admins, Google-friendly profiles and favourites.

-- 1) Roles: member / admin / superadmin (no more "approved" flag)
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'member' where role = 'admin' and approved = false;
alter table public.profiles add constraint profiles_role_check check (role in ('member','admin','superadmin'));
alter table public.profiles alter column role set default 'member';

create or replace function public.is_approved_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','superadmin'))
$$;

create or replace function public.is_superadmin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'superadmin')
$$;

alter table public.profiles drop column approved;

-- 2) New accounts become members; Google sign-ins use their Google name
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      split_part(new.email, '@', 1)
    )
  );
  return new;
end $$;

-- 3) Favourites (private to each user)
create table public.favourites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  venue_id uuid not null references public.venues(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, venue_id)
);
alter table public.favourites enable row level security;
create policy "own favourites read"   on public.favourites for select using (user_id = auth.uid());
create policy "own favourites add"    on public.favourites for insert with check (user_id = auth.uid());
create policy "own favourites remove" on public.favourites for delete using (user_id = auth.uid());
grant select, insert, delete on public.favourites to authenticated;

-- 4) Owner-only tools for managing admins (no secret key needed in the website)
create or replace function public.admin_list_accounts()
returns table (id uuid, display_name text, email text, role text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'Not allowed'; end if;
  return query
    select p.id, p.display_name, u.email::text, p.role, p.created_at
    from public.profiles p join auth.users u on u.id = p.id
    order by p.created_at desc;
end $$;

create or replace function public.admin_set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'Not allowed'; end if;
  if new_role not in ('member','admin') then raise exception 'Invalid role'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;
  update public.profiles set role = new_role where id = target and role <> 'superadmin';
end $$;

revoke execute on function public.admin_list_accounts() from public, anon;
revoke execute on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_list_accounts() to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
