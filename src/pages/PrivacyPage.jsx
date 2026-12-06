import { Link } from 'react-router-dom'

export default function PrivacyPage() {
  return (
    <div className="login-page">
      <header className="topbar">
        <Link to="/" className="back">← Back to map</Link>
        <h1>Dance Spots SG</h1>
      </header>
      <main className="login-main">
        <article className="legal">
          <h1>Privacy policy</h1>
          <p>Last updated: 6 December 2026</p>

          <h2>What we collect</h2>
          <p>
            You can browse Dance Spots SG without an account. If you create one, we store your email
            address and display name. If you sign in with Google, we receive your Google name and email
            address only. We never see your Google password.
          </p>
          <p>
            Members' saved spots are stored against their account and are visible only to them. Admins'
            posts (spots, photos, and edits) are shown publicly with the admin's display name and the time.
          </p>

          <h2>How we use it</h2>
          <p>
            Only to run accounts, show your saved spots, and credit admin posts. We don't sell your data
            and we don't show ads.
          </p>

          <h2>Services we rely on</h2>
          <p>
            Supabase (accounts and database), Vercel (hosting), Google (sign-in), and OpenStreetMap (map
            images, which receive your IP address when the map loads).
          </p>

          <h2>Your choices</h2>
          <p>
            To see or delete your account and its data, email us at the address below.
          </p>

          <h2>Contact</h2>
          <p>spot-support-group@googlegroups.com</p>
        </article>
      </main>
    </div>
  )
}