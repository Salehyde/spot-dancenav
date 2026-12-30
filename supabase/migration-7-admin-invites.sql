-- Run once in Supabase: SQL Editor > New query > Run.
-- Adds temporary-password admin invites (valid for 3 days) and everything that goes with them.

-- 1) Private table for pending invites. Nobody can read it through the website:
--    it has no access rules at all, so only the functions below and the invite service can use it.
create table public.admin_invites (
  user_id uuid primary key references auth.users(id) on delete cascade,
  temp_hash text not null,                      -- fingerprint of the temporary password, to prove it was changed
  expires_at timestamptz not null,
  invited_by uuid,
  invited_at timestamptz not null default now()
);
alter table public.admin_invites enable row level security;
revoke all on public.admin_invites from anon, authenticated;

-- 2) New kinds of entries in the admin activity log
alter table public.activity_log drop constraint if exists activity_log_action_check;
alter table public.activity_log add constraint activity_log_action_check
  check (action in ('pin_created','pin_updated','pin_deleted','photo_added','photo_removed',
                    'admin_promoted','admin_demoted','admin_removed',
                    'admin_invited','admin_invite_resent','admin_invite_cancelled','admin_invite_accepted'));

-- 3) An invited admin has no admin powers until they have chosen their own password
create or replace function public.is_approved_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','superadmin'))
     and not exists (select 1 from public.admin_invites i where i.user_id = auth.uid())
$$;

-- 4) "Do I have a pending invite?" (the website asks this after login)
create or replace function public.my_invite_status()
returns table (pending boolean, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select (i.user_id is not null), i.expires_at
  from (select 1) s
  left join public.admin_invites i on i.user_id = auth.uid()
$$;

-- 5) Used by the invite service only: start (or restart) the 3-day clock
create or replace function public.register_invite(p_user uuid, p_actor uuid, p_action text)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  exp timestamptz := now() + interval '3 days';
  target_name text;
  actor_name text;
begin
  if p_action not in ('admin_invited', 'admin_invite_resent') then raise exception 'Invalid action'; end if;

  insert into public.admin_invites (user_id, temp_hash, expires_at, invited_by)
  values (p_user, (select encrypted_password from auth.users where id = p_user), exp, p_actor)
  on conflict (user_id) do update
    set temp_hash = excluded.temp_hash, expires_at = excluded.expires_at,
        invited_by = excluded.invited_by, invited_at = now();

  update public.profiles set role = 'admin' where id = p_user and role <> 'superadmin';

  select display_name into target_name from public.profiles where id = p_user;
  select display_name into actor_name from public.profiles where id = p_actor;
  insert into public.activity_log (actor_id, actor_name, type, action, details)
  values (p_actor, coalesce(actor_name, 'System'), 'admin', p_action,
          jsonb_build_object('target_id', p_user, 'target_name', target_name, 'expires_at', exp));
  return exp;
end $$;

-- 6) Used by the invite service only: cancel a pending invite and remove the account
create or replace function public.cancel_invite(p_user uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  target_name text;
  actor_name text;
begin
  if not exists (select 1 from public.admin_invites where user_id = p_user) then
    raise exception 'There is no pending invite for that account';
  end if;
  select display_name into target_name from public.profiles where id = p_user;
  select display_name into actor_name from public.profiles where id = p_actor;
  insert into public.activity_log (actor_id, actor_name, type, action, details)
  values (p_actor, coalesce(actor_name, 'System'), 'admin', 'admin_invite_cancelled',
          jsonb_build_object('target_id', p_user, 'target_name', target_name));
  perform set_config('app.skip_admin_removed_log', '1', true);   -- we logged it ourselves just above
  delete from auth.users where id = p_user;
  perform set_config('app.skip_admin_removed_log', '', true);
end $$;

-- 7) Called by the new admin after they have set their own password
create or replace function public.complete_invite() returns void
language plpgsql security definer set search_path = public as $$
declare
  inv record;
  cur text;
  me text;
begin
  select * into inv from public.admin_invites where user_id = auth.uid();
  if not found then return; end if;
  if inv.expires_at < now() then
    raise exception 'This invite has expired. Ask the owner to send a new one.';
  end if;
  select encrypted_password into cur from auth.users where id = auth.uid();
  if cur is null or cur = inv.temp_hash then
    raise exception 'Choose a new password first.';
  end if;
  select display_name into me from public.profiles where id = auth.uid();
  delete from public.admin_invites where user_id = auth.uid();
  insert into public.activity_log (actor_id, actor_name, type, action, details)
  values (auth.uid(), coalesce(me, 'System'), 'admin', 'admin_invite_accepted',
          jsonb_build_object('target_id', auth.uid(), 'target_name', me));
end $$;

-- 8) Removing an admin must not log a second entry when an invite is cancelled
create or replace function public.log_profile_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.skip_admin_removed_log', true), '') = '1' then return old; end if;
  if old.role in ('admin','superadmin') then
    insert into public.activity_log (actor_id, actor_name, type, action, details)
    values (auth.uid(), public.log_actor(), 'admin', 'admin_removed',
            jsonb_build_object('target_id', old.id, 'target_name', old.display_name, 'from', old.role));
  end if;
  return old;
end $$;

-- 9) Promote / demote: not allowed while an invite is pending
create or replace function public.admin_set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
declare
  old_role text;
  target_name text;
begin
  if not public.is_superadmin() then raise exception 'Not allowed'; end if;
  if new_role not in ('member','admin') then raise exception 'Invalid role'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if exists (select 1 from public.admin_invites where user_id = target) then
    raise exception 'This person has a pending invite. Resend or cancel it instead.';
  end if;

  select role, display_name into old_role, target_name from public.profiles where id = target;
  if old_role is null or old_role = 'superadmin' then return; end if;

  update public.profiles set role = new_role where id = target;

  if old_role <> new_role then
    insert into public.activity_log (actor_id, actor_name, type, action, details)
    values (auth.uid(), public.log_actor(), 'admin',
            case when new_role = 'admin' then 'admin_promoted' else 'admin_demoted' end,
            jsonb_build_object('target_id', target, 'target_name', target_name, 'from', old_role, 'to', new_role));
  end if;
end $$;

-- 10) The owner's account list now includes invite expiry
drop function if exists public.admin_list_accounts();
create function public.admin_list_accounts()
returns table (id uuid, display_name text, email text, role text, created_at timestamptz, invite_expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'Not allowed'; end if;
  return query
    select p.id, p.display_name, u.email::text, p.role, p.created_at, i.expires_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.admin_invites i on i.user_id = p.id
    order by p.created_at desc;
end $$;

-- 11) Who may call what
revoke execute on function public.register_invite(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.cancel_invite(uuid, uuid) from public, anon, authenticated;
grant execute on function public.register_invite(uuid, uuid, text) to service_role;
grant execute on function public.cancel_invite(uuid, uuid) to service_role;

revoke execute on function public.my_invite_status() from public, anon;
revoke execute on function public.complete_invite() from public, anon;
revoke execute on function public.admin_list_accounts() from public, anon;
revoke execute on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.my_invite_status() to authenticated;
grant execute on function public.complete_invite() to authenticated;
grant execute on function public.admin_list_accounts() to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
