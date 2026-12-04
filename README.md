# Dance Spots SG

Map of places in Singapore to practise dance or film K-pop covers. React + Vite + Leaflet + Supabase.

## Setup
1. Create a free project at supabase.com.
2. Supabase dashboard > SQL Editor > paste `supabase/schema.sql` > Run.
3. Project Settings > API: copy the Project URL and the `anon` public key into a new `.env` (see `.env.example`).
4. `npm install` then `npm run dev`.
5. Click "Admin login" > "Request admin access" to create your account (confirm the email if asked).
6. Make yourself the owner by running this in the SQL Editor (use your email):

   update public.profiles set approved = true, role = 'superadmin'
   where id = (select id from auth.users where email = 'you@example.com');

7. Log out and in again. You'll see "+ Add pin" and "Admins" (to approve other people).

## Deploy
Push to GitHub, import into Vercel or Netlify, add the same two env vars. In Supabase > Authentication > URL Configuration, add your live URL.

## Known gaps
- `src/data/singapore.json` is a rough hand-drawn outline. Swap in an accurate boundary (e.g. from data.gov.sg) later.
- Deleting a pin doesn't delete its image from storage yet.
- No pin editing yet (delete and re-add).
