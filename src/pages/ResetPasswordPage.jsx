import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkPassword } from '../lib/validation'
import { friendlyError } from '../lib/errors'
import { useToast } from '../components/Toasts'
import AuthShell from '../components/AuthShell'
import PasswordChecklist from '../components/PasswordChecklist'

export default function ResetPasswordPage({ auth }) {
  const navigate = useNavigate()
  const toast = useToast()
  // Read the address once, before Supabase tidies it. An expired link comes back with an error in it.
  const [hash] = useState(() => window.location.hash)
  const linkProblem = /error_code=|[#&]error=/.test(hash)

  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const check = checkPassword(pw, { email: auth.user?.email })

  if (!auth.ready) {
    return <AuthShell title="Choose a new password"><p className="muted">Checking your link…</p></AuthShell>
  }

  // No valid session means the link was opened too late (or isn't a reset link at all)
  if (linkProblem || !auth.user) {
    return (
      <AuthShell title="This link has expired">
        <section className="login-card">
          <p>Reset links only work for 30 minutes, and each one can be used once. You can ask for a new one.</p>
          <Link className="btn primary block" to="/forgot-password">Get a new link</Link>
          <p className="small"><Link className="link-a" to="/login">Back to log in</Link></p>
        </section>
      </AuthShell>
    )
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!check.ok) return setError('Choose a password that meets every rule below.')
    if (pw !== pw2) return setError('The two passwords don’t match.')

    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) {
      setBusy(false)
      return setError(friendlyError(error, error.message))
    }
    auth.finishRecovery()
    await auth.signOut()
    toast.success('Your password has been updated. Log in with your new password.')
    navigate('/login', { replace: true })
  }

  return (
    <AuthShell title="Choose a new password">
      <section className="login-card">
        <form onSubmit={submit} noValidate>
          <p className="muted">You opened a reset link for <strong>{auth.user.email}</strong>. Choose a new password to continue.</p>
          <label>New password
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
          </label>
          <PasswordChecklist rules={check.rules} />
          <label>Confirm new password
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
        <p className="small">
          <button className="link-a linkbtn" onClick={async () => { await auth.signOut(); navigate('/login') }}>Cancel and log out</button>
        </p>
      </section>
    </AuthShell>
  )
}
