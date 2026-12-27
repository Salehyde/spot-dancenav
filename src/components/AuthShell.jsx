import { Link } from 'react-router-dom'

// Page frame for the single-card pages (forgot and reset password)
export default function AuthShell({ title, children }) {
  return (
    <div className="login-page">
      <header className="topbar">
        <Link to="/" className="back">← Back to map</Link>
        <h1>Dance Spots SG</h1>
      </header>
      <main className="login-main auth-single">
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  )
}
