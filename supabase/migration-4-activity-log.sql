-- Run once in Supabase: SQL Editor > New query > Run.
-- Records every admin change to spots (and role changes) in a log only admins can read.
-- The log is written by database triggers, so it can't be skipped or faked from the website.

create table public.activity_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,            -- no foreign keys on purpose: history must survive deleted pins and accounts
  actor_name text not null, -- name at the time of the action
  action text not null check (action in
    ('venue_created','venue_updated','venue_deleted','labels_added','labels_removed','role_changed')),
  venue_id uuid,
  venue_name text,
  details jsonb not null default '{}'::jsonb
);
create index activity_log_created_idx on public.activity_log (created_at desc);
create index activity_log_venue_idx   on public.activity_log (venue_id, created_at desc);

alter table public.activity_log enable row level security;
-- Admins and the owner can read. Nobody can insert, edit or delete through the website.
create policy "admins read activity" on public.activity_log for select using (public.is_approved_admin());
grant select on public.activity_log to authenticated;

-- ───────── Pin created ─────────
create function public.log_venue_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_log (actor_id, actor_name, action, venue_id, venue_name, details)
  values (auth.uid(),
          coalesce((select display_name from public.profiles where id = auth.uid()), 'System'),
          'venue_created', new.id, new.name,
          jsonb_build_object('snapshot', to_jsonb(new)));
  return new;
end $$;
create trigger venues_log_insert after insert on public.venues
  for each row execute function public.log_venue_insert();

-- ───────── Pin edited (details, photo, location, verification) ─────────
create function public.log_venue_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
  changes jsonb := '{}'::jsonb;
begin
  for k in select jsonb_object_keys(n) loop
    if k in ('id','created_at','created_by','updated_at','updated_by','lat','lng') then continue; end if;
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

  insert into public.activity_log (actor_id, actor_name, action, venue_id, venue_name, details)
  values (auth.uid(),
          coalesce((select display_name from public.profiles where id = auth.uid()), 'System'),
          'venue_updated', new.id, new.name,
          jsonb_build_object('changes', changes));
  return new;
end $$;
create trigger venues_log_update after update on public.venues
  for each row execute function public.log_venue_update();

-- ───────── Pin deleted (keeps a full copy so it could be restored later) ─────────
create function public.log_venue_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_log (actor_id, actor_name, action, venue_id, venue_name, details)
  values (auth.uid(),
          coalesce((select display_name from public.profiles where id = auth.uid()), 'System'),
          'venue_deleted', old.id, old.name,
          jsonb_build_object(
            'snapshot', to_jsonb(old),
            'labels', coalesce((
              select jsonb_agg(l.name order by l.name)
              from public.venue_labels vl join public.labels l on l.id = vl.label_id
              where vl.venue_id = old.id), '[]'::jsonb)));
  return old;
end $$;
create trigger venues_log_delete before delete on public.venues
  for each row execute function public.log_venue_delete();

-- ───────── Labels added (one entry per save, not per label) ─────────
create function public.log_labels_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  actor text := coalesce((select display_name from public.profiles where id = auth.uid()), 'System');
begin
  for r in
    select nr.venue_id, v.name as venue_name, jsonb_agg(l.name order by l.name) as names
    from new_rows nr
    join public.labels l on l.id = nr.label_id
    left join public.venues v on v.id = nr.venue_id
    group by nr.venue_id, v.name
  loop
    -- Labels saved with a brand-new pin are folded into its "created" entry
    update public.activity_log
       set details = details || jsonb_build_object('labels', r.names)
     where id = (
       select id from public.activity_log
       where action = 'venue_created' and venue_id = r.venue_id
         and actor_id is not distinct from auth.uid()
         and created_at > now() - interval '60 seconds'
         and (details -> 'labels') is null
       order by id desc limit 1);

    if not found then
      insert into public.activity_log (actor_id, actor_name, action, venue_id, venue_name, details)
      values (auth.uid(), actor, 'labels_added', r.venue_id, r.venue_name,
              jsonb_build_object('labels', r.names));
    end if;
  end loop;
  return null;
end $$;
create trigger venue_labels_log_insert after insert on public.venue_labels
  referencing new table as new_rows for each statement execute function public.log_labels_added();

-- ───────── Labels removed ─────────
create function public.log_labels_removed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  actor text := coalesce((select display_name from public.profiles where id = auth.uid()), 'System');
begin
  for r in
    select ol.venue_id, v.name as venue_name, jsonb_agg(l.name order by l.name) as names
    from old_rows ol
    join public.labels l on l.id = ol.label_id
    join public.venues v on v.id = ol.venue_id   -- inner join: skips labels removed because the pin was deleted
    group by ol.venue_id, v.name
  loop
    insert into public.activity_log (actor_id, actor_name, action, venue_id, venue_name, details)
    values (auth.uid(), actor, 'labels_removed', r.venue_id, r.venue_name,
            jsonb_build_object('labels', r.names));
  end loop;
  return null;
end $$;
create trigger venue_labels_log_delete after delete on public.venue_labels
  referencing old table as old_rows for each statement execute function public.log_labels_removed();

-- ───────── Admin role changes (owner actions) ─────────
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
    insert into public.activity_log (actor_id, actor_name, action, details)
    values (auth.uid(),
            coalesce((select display_name from public.profiles where id = auth.uid()), 'System'),
            'role_changed',
            jsonb_build_object('target_id', target, 'target_name', target_name, 'from', old_role, 'to', new_role));
  end if;
end $$;

-- ───────── Backfill: record the pins that already exist as "created" ─────────
-- (Earlier edits weren't tracked, so history starts from each pin's creation.)
insert into public.activity_log (created_at, actor_id, actor_name, action, venue_id, venue_name, details)
select v.created_at, v.created_by, coalesce(p.display_name, 'Unknown'), 'venue_created', v.id, v.name,
       jsonb_build_object(
         'snapshot', to_jsonb(v),
         'backfilled', true,
         'labels', coalesce((
           select jsonb_agg(l.name order by l.name)
           from public.venue_labels vl join public.labels l on l.id = vl.label_id
           where vl.venue_id = v.id), '[]'::jsonb))
from public.venues v
left join public.profiles p on p.id = v.created_by;
