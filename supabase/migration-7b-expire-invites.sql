-- OPTIONAL but recommended. Run after migration-7.
-- Every 10 minutes, locks the login of anyone whose 3-day invite has run out, so they truly cannot log in.
-- (The website and database already stop them using admin powers the moment it expires; this closes the last gap.)
-- Resending an invite from the Admins panel unlocks them again.
--
-- If this errors on "pg_cron", turn it on first: Supabase dashboard > Database > Extensions > pg_cron > Enable.

create extension if not exists pg_cron;

select cron.schedule(
  'lock-expired-admin-invites',
  '*/10 * * * *',
  $$
    update auth.users u
       set banned_until = now() + interval '100 years'
      from public.admin_invites i
     where i.user_id = u.id
       and i.expires_at < now()
       and (u.banned_until is null or u.banned_until < now())
  $$
);
