import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkPassword } from '../lib/validation'
import { friendlyError } from '../lib/errors'
import { formatDMY, formatHM } from '../lib/format'
import { useToast } from '../components/Toasts'
import AuthShell from '../components/AuthShell'
import PasswordChecklist from '../components/PasswordChecklist'

// First login of an invited admin: replace the temporary password with their own
export default function SetPasswordPage({ auth }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const check = checkPassword(pw, { email: auth.user?.email })

  if (!auth.ready) return <AuthShell title="Choose your password"><p className="muted">Loading…</p></AuthShell>
  if (!auth.user) return <Navigate to="/login" replace />
  if (!auth.invite?.pending) return <Navigate to="/" replace />

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!check.ok) return setError('Choose a password that meets every rule below.')
    if (pw !== pw2) return setError('The two passwords don’t match.')

    setBusy(true)
    const { error: upErr } = await supabase.auth.updateUser({ password: pw })
    if (upErr) { setBusy(false); return setError(friendlyError(upErr, upErr.message)) }
    const { error: doneErr } = await supabase.rpc('complete_invite')
    if (doneErr) { setBusy(false); return setError(friendlyError(doneErr, doneErr.message)) }

    await auth.refresh()
    toast.success('Password saved. You now have admin access.')
    navigate('/', { replace: true })
  }

  return (
    <AuthShell title="Choose your password">
      <section className="login-card">
        <p className="muted">
          Welcome! Your temporary password was only for this first login
          {auth.invite.expires_at && <> (it works until {formatDMY(auth.invite.expires_at)} {formatHM(auth.invite.expires_at)})</>}.
          Choose your own to get started as an admin.
        </p>
        <form onSubmit={submit} noValidate>
          <label>New password
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
          </label>
          <PasswordChecklist rules={check.rules} />
          <label>Confirm new password
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
        </form>
        <p className="small">
          <button className="link-a linkbtn" onClick={async () => { await auth.signOut(); navigate('/login') }}>Log out</button>
        </p>
      </section>
    </AuthShell>
  )
}
