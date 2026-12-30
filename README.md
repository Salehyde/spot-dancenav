# Dance Spots SG

Map of places in Singapore to practise dance, film K-pop covers, or rent a studio. React + Vite + Leaflet + Supabase.

## Tech Stack

### Front end

| Technology | Version | Role |
|---|---|---|
| [React](https://react.dev) | 18.3 | The user interface |
| [Vite](https://vitejs.dev) | 5.4 (with `@vitejs/plugin-react` 4) | Dev server and production build |
| [React Router](https://reactrouter.com) | 6 | Pages such as `/login`, `/profile` and `/activity` |
| [Leaflet](https://leafletjs.com) + [react-leaflet](https://react-leaflet.js.org) | 1.9 and 4.2 | The interactive map and pins |
| [@supabase/supabase-js](https://github.com/supabase/supabase-js) | 2 (2.45 or newer) | Talks to the database, login and file storage |
| Plain CSS | n/a | Styling, with the DM Sans and Sora fonts from Google Fonts |

Exact versions are in `package.json` and `package-lock.json`. Node.js 18 or newer is needed to run Vite 5.

### Services

| Service | Role |
|---|---|
| [Supabase](https://supabase.com) | The back end: Postgres database with Row Level Security, login (email and Google), photo storage, the invite service (an Edge Function) and a scheduled job (`pg_cron`) |
| [Vercel](https://vercel.com) | Hosts the website and redeploys it every time you push to GitHub |
| [GitHub](https://github.com) | Source code, and the trigger for Vercel deployments |
| [Brevo](https://www.brevo.com) | Sends email: sign-up and password-reset emails (through Supabase's SMTP settings) and admin invites (through its API) |
| [Google Cloud](https://console.cloud.google.com) | The OAuth client behind "Continue with Google" (optional) |
| [OpenStreetMap](https://www.openstreetmap.org) | Map tiles |

## Setup

You will need Node.js 18 or newer, Git, and free accounts on Supabase, GitHub and Vercel. Brevo and Google Cloud are optional while you test locally.

### 1. Create the database

1. Create a free project at supabase.com.
2. In the Supabase dashboard, open SQL Editor and run these files from the `supabase/` folder **in this order, each in its own new query**:
   1. `schema.sql`
   2. `migration-2-edit-pins.sql`
   3. `migration-3-members-favourites.sql`
   4. `migration-4-activity-log.sql`
   5. `migration-5-activity-table.sql`
   6. `migration-6-input-hardening.sql`
   7. `migration-7-admin-invites.sql`
   8. `migration-7b-expire-invites.sql` (optional: locks expired admin invites. If it complains about `pg_cron`, enable it under Database > Extensions first.)
   9. `migration-8-profile.sql`
   10. `migration-9a-studio-type.sql`
   11. `migration-9b-studio-fields.sql` (run only after 9a has finished)
3. Go to Project Settings > API and copy the **Project URL** and the **publishable key**.

### 2. Run it locally

1. Copy `.env.example` to a new file called `.env` and fill it in:

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-key
   ```

   Never put the Supabase **secret** key in this file or anywhere in the website. `.env` is listed in `.gitignore`, so it is not committed.
2. Run `npm install`, then `npm run dev`, and open http://localhost:5173.

### 3. Create the owner account

1. On the login page, use the **Member** card and choose **Sign up**. (The Admin card is only for admins who have been invited.)
2. In the Supabase SQL Editor, make yourself the owner, using your own email:

   ```sql
   update public.profiles set role = 'superadmin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. Log out and back in. You will now see **+ Add pin**, **Activity** and **Admins** in the top bar. From the Admins panel you can invite new admins or promote existing members.

### 4. Login and email settings (Supabase)

1. **Authentication > URL Configuration:** set the Site URL to your live address, and add Redirect URLs for your live address and `http://localhost:5173`, each also with `/reset-password` on the end.
2. **Authentication > Sign In / Providers > Email:** set Email OTP expiration to `1800` (reset links last 30 minutes), set the minimum password length to `10`, and turn on Confirm email once email sending works.
3. **Google sign-in (optional):** create a Web application OAuth client in Google Cloud. Add your live address and `http://localhost:5173` as authorised JavaScript origins, and `https://YOUR-PROJECT-ID.supabase.co/auth/v1/callback` as the authorised redirect URI. Paste the Client ID and secret into Authentication > Sign In / Providers > Google, and publish the consent screen.
4. **Email through Brevo:** create a Brevo account and verify a sender address. Then in Supabase go to Authentication > Emails > SMTP Settings, turn on custom SMTP, and enter:
   - Host `smtp-relay.brevo.com`, port `587`
   - Username: your Brevo **SMTP login** (it ends in `@smtp-brevo.com`)
   - Password: your Brevo **SMTP key**
   - Sender email: your verified sender, and a sender name

   Brevo may need to activate transactional sending on your account first. Supabase's built-in email service only reaches your own team members and is limited to 2 emails an hour.

### 5. Admin invite service (Supabase Edge Function)

Inviting a new admin sends them an emailed temporary password that works for 3 days. This runs as a Supabase Edge Function, because it needs the secret key, which must never be in the website.

1. In Supabase, open Edge Functions and create a function named exactly `invite-admin`. Paste in the contents of `supabase/functions/invite-admin/index.ts` and deploy it.
2. In Edge Functions > Secrets, add:

   | Secret | Value |
   |---|---|
   | `SITE_URL` | Your live address |
   | `ALLOWED_ORIGINS` | Your live address and `http://localhost:5173`, separated by a comma |
   | `MAIL_PROVIDER` | `brevo` |
   | `MAIL_API_KEY` | Your Brevo **API key** (this is different from the SMTP key) |
   | `MAIL_FROM_EMAIL` | Your verified Brevo sender |
   | `MAIL_FROM_NAME` | The name people see, for example `Dance Spots SG` |

3. If the function reports that it is not configured, add a secret called `SERVICE_ROLE_KEY` containing your project's service role key.

## Deploy

1. Run any new database migrations in Supabase first, so the database is ready before the new code reaches it.
2. Push to GitHub.
3. In Vercel, import the repository. Vite is detected automatically (build command `npm run build`, output folder `dist`).
4. Add the same two environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. In Supabase > Authentication > URL Configuration, make sure your live address and its `/reset-password` address are listed. If you use Google sign-in, add the live address in Google Cloud too.
6. From then on, every push to the main branch redeploys the site. `vercel.json` makes direct links such as `/login` and `/privacy` work.

The invite service is not part of the Vercel build. Update it by pasting the new code into Supabase (Edge Functions) and deploying it there.

## Known limitations

- The Singapore outline overlay was removed because the hand-drawn placeholder was inaccurate. An official boundary is still to be added.
- Moving a pin does not update its region automatically.
- Replaced or removed photos stay in storage.
- Email confirmation is off while testing. Turn it on once email sending is reliable.
- Emails sent from a Gmail address through Brevo can land in spam. A domain of your own, with the sender authenticated, would fix most of that.
- Deleted pins and removed admins cannot be restored yet, although the activity log keeps a full copy of each deleted pin.
- There is no search, list view, or shelter and crowd filters yet.
- There is no self-serve account deletion.
- The OpenStreetMap public tile server suits small traffic, and Supabase free projects pause after about a week of inactivity.
- The phone layout works, but the top bar is crowded and has not had a full design pass.
