-- Run once in Supabase: SQL Editor > New query > Run.
-- Reshapes the activity log into Create / Update / Delete / Admin Change entries,
-- keeps enough detail to show before-and-after, and logs admins being promoted, demoted or removed.

-- 0) Start the log fresh. It only holds test data from the last few days;
--    your existing pins are re-listed as "created" at the end of this script.
delete from public.activity_log;

-- 1) New shape
alter table public.activity_log drop constraint if exists activity_log_action_check;
alter table public.activity_log add column type text not null;
alter table public.activity_log add constraint activity_log_type_check
  check (type in ('create','update','delete','admin'));
alter table public.activity_log add constraint activity_log_action_check
  check (action in ('pin_created','pin_updated','pin_deleted','photo_added','photo_removed',
                    'admin_promoted','admin_demoted','admin_removed'));
create index if not exists activity_log_type_idx on public.activity_log (type, created_at desc);

-- 2) Let an admin be removed completely: pins they posted stay, credited as "Unknown"
alter table public.venues alter column created_by drop not null;
alter table public.venues drop constraint if exists venues_created_by_fkey;
alter table public.venues add constraint venues_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.venues drop constraint if exists venues_updated_by_fkey;
alter table public.venues add constraint venues_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

create or replace function public.venues_set_audit() returns trigger
language plpgsql as $$
begin
  -- Skip when the update comes from the database tidying up after a deleted account
  if pg_trigger_depth() > 1 then return new; end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

-- 3) Helper: who is acting ("System" = changed directly in Supabase, not through the app)
create or replace function public.log_actor() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select display_name from public.profiles where id = auth.uid()), 'System')
$$;

-- 4) Pin created
create or replace function public.log_venue_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
  values (auth.uid(), public.log_actor(), 'create', 'pin_created', new.id, new.name,
          jsonb_build_object('pin', to_jsonb(new) - array['created_by','created_at','updated_by','updated_at']));
  return new;
end $$;

-- 5) Pin updated. Photos get their own rows: a new photo is a "create", a removed photo is a "delete".
create or replace function public.log_venue_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
  changes jsonb := '{}'::jsonb;
  who text := public.log_actor();
  omit text[] := array['created_by','created_at','updated_by','updated_at'];
begin
  if old.image_url is distinct from new.image_url then
    if old.image_url is not null then
      insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
      values (auth.uid(), who, 'delete', 'photo_removed', new.id, new.name,
              jsonb_build_object('image_url', old.image_url));
    end if;
    if new.image_url is not null then
      insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
      values (auth.uid(), who, 'create', 'photo_added', new.id, new.name,
              jsonb_build_object('image_url', new.image_url));
    end if;
  end if;

  for k in select jsonb_object_keys(n) loop
    if k in ('id','created_at','created_by','updated_at','updated_by','lat','lng','image_url') then continue; end if;
    if (o -> k) is distinct from (n -> k) then
      changes := changes || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k));
    end if;
  end loop;

  if old.lat is distinct from new.lat or old.lng is distinct from new.lng then
    changes := changes || jsonb_build_object('location', jsonb_build_object(
      'from', jsonb_build_object('lat', old.lat, 'lng', old.lng),
      'to',   jsonb_build_object('lat', new.lat, 'lng', new.lng)));
  end if;

  if changes = '{}'::jsonb then return new; end if;

  insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
  values (auth.uid(), who, 'update', 'pin_updated', new.id, new.name,
          jsonb_build_object(
            'changes', changes,
            'after', n - omit,
            'labels_now', coalesce((
              select jsonb_agg(l.name order by l.name)
              from public.venue_labels vl join public.labels l on l.id = vl.label_id
              where vl.venue_id = new.id), '[]'::jsonb)));
  return new;
end $$;

-- 6) Pin deleted (keeps a full copy of the pin)
create or replace function public.log_venue_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
  values (auth.uid(), public.log_actor(), 'delete', 'pin_deleted', old.id, old.name,
          jsonb_build_object(
            'pin', to_jsonb(old) - array['created_by','created_at','updated_by','updated_at'],
            'labels', coalesce((
              select jsonb_agg(l.name order by l.name)
              from public.venue_labels vl join public.labels l on l.id = vl.label_id
              where vl.venue_id = old.id), '[]'::jsonb)));
  return old;
end $$;

-- 7) Label changes are folded into the pin's own entry instead of making noise
create or replace function public.log_label_change(p_venue uuid, p_name text, p_added jsonb, p_removed jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  now_labels jsonb := coalesce((
    select jsonb_agg(l.name order by l.name)
    from public.venue_labels vl join public.labels l on l.id = vl.label_id
    where vl.venue_id = p_venue), '[]'::jsonb);
  omit text[] := array['created_by','created_at','updated_by','updated_at'];
begin
  -- a) labels saved together with a brand-new pin belong to its "create" entry
  if p_added is not null then
    update public.activity_log
       set details = details || jsonb_build_object('labels', p_added)
     where id = (select id from public.activity_log
                 where action = 'pin_created' and venue_id = p_venue
                   and actor_id is not distinct from auth.uid()
                   and created_at > now() - interval '60 seconds'
                   and (details -> 'labels') is null
                 order by id desc limit 1);
    if found then return; end if;
  end if;

  -- b) otherwise fold into this admin's update from the last minute
  update public.activity_log
     set details = details || jsonb_build_object(
           'labels_added',   coalesce(details -> 'labels_added',   '[]'::jsonb) || coalesce(p_added,   '[]'::jsonb),
           'labels_removed', coalesce(details -> 'labels_removed', '[]'::jsonb) || coalesce(p_removed, '[]'::jsonb),
           'labels_now', now_labels)
   where id = (select id from public.activity_log
               where action = 'pin_updated' and venue_id = p_venue
                 and actor_id is not distinct from auth.uid()
                 and created_at > now() - interval '60 seconds'
               order by id desc limit 1);
  if found then return; end if;

  -- c) or start a new update entry
  insert into public.activity_log (actor_id, actor_name, type, action, venue_id, venue_name, details)
  values (auth.uid(), public.log_actor(), 'update', 'pin_updated', p_venue, p_name,
          jsonb_build_object(
            'changes', '{}'::jsonb,
            'after', (select to_jsonb(v) - omit from public.venues v where v.id = p_venue),
            'labels_added',   coalesce(p_added,   '[]'::jsonb),
            'labels_removed', coalesce(p_removed, '[]'::jsonb),
            'labels_now', now_labels));
end $$;
revoke execute on function public.log_label_change(uuid, text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.log_labels_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select nr.venue_id, v.name as venue_name, jsonb_agg(l.name order by l.name) as names
    from new_rows nr
    join public.labels l on l.id = nr.label_id
    left join public.venues v on v.id = nr.venue_id
    group by nr.venue_id, v.name
  loop
    perform public.log_label_change(r.venue_id, r.venue_name, r.names, null);
  end loop;
  return null;
end $$;

create or replace function public.log_labels_removed() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select ol.venue_id, v.name as venue_name, jsonb_agg(l.name order by l.name) as names
    from old_rows ol
    join public.labels l on l.id = ol.label_id
    join public.venues v on v.id = ol.venue_id   -- inner join: skips labels removed because the pin was deleted
    group by ol.venue_id, v.name
  loop
    perform public.log_label_change(r.venue_id, r.venue_name, null, r.names);
  end loop;
  return null;
end $$;

-- 8) Admin changes: promoted, demoted (by the owner in the app) and removed (account deleted)
create or replace function public.admin_set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
declare
  old_role text;
  target_name text;
begin
  if not public.is_superadmin() then raise exception 'Not allowed'; end if;
  if new_role not in ('member','admin') then raise exception 'Invalid role'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;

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

create or replace function public.log_profile_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role in ('admin','superadmin') then
    insert into public.activity_log (actor_id, actor_name, type, action, details)
    values (auth.uid(), public.log_actor(), 'admin', 'admin_removed',
            jsonb_build_object('target_id', old.id, 'target_name', old.display_name, 'from', old.role));
  end if;
  return old;
end $$;
create trigger profiles_log_delete after delete on public.profiles
  for each row execute function public.log_profile_delete();

-- 9) Re-list existing pins as "created"
insert into public.activity_log (created_at, actor_id, actor_name, type, action, venue_id, venue_name, details)
select v.created_at, v.created_by, coalesce(p.display_name, 'Unknown'), 'create', 'pin_created', v.id, v.name,
       jsonb_build_object(
         'pin', to_jsonb(v) - array['created_by','created_at','updated_by','updated_at'],
         'backfilled', true,
         'labels', coalesce((
           select jsonb_agg(l.name order by l.name)
           from public.venue_labels vl join public.labels l on l.id = vl.label_id
           where vl.venue_id = v.id), '[]'::jsonb))
from public.venues v
left join public.profiles p on p.id = v.created_by;
