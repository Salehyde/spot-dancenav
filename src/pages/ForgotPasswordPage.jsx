import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkEmail } from '../lib/validation'
import { friendlyError } from '../lib/errors'
import AuthShell from '../components/AuthShell'

const COOLDOWN_SECONDS = 60 // Supabase allows one email per address per minute

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function submit(e) {
    e.preventDefault()
    setError('')
    const c = checkEmail(email)
    if (!c.ok) return setError(c.message)

    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(c.value, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)

    if (error) {
      if (error.status === 429 || /rate limit|security purposes/i.test(error.message)) {
        setWait(COOLDOWN_SECONDS)
        return setError('Please wait a minute before asking for another link.')
      }
      return setError(friendlyError(error, 'We couldn’t send the link just now. Please try again in a moment.'))
    }
    // Same message whether or not the address has an account, so nobody can use this form to find out who is registered
    setSent(true)
    setWait(COOLDOWN_SECONDS)
  }

  return (
    <AuthShell title="Reset your password">
      <section className="login-card">
        {sent ? (
          <>
            <p>
              If an account exists for <strong>{email.trim().toLowerCase()}</strong>, a reset link is on its way.
              The link works for <strong>30 minutes</strong>. After that, come back here to get a new one.
            </p>
            <p className="muted small">Nothing in your inbox? Check spam, then try again.</p>
            <button className="btn block" disabled={wait > 0 || busy} onClick={submit}>
              {wait > 0 ? `Send again in ${wait}s` : 'Send the link again'}
            </button>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <p className="muted">Enter the email you signed up with and we’ll send you a link to choose a new password.</p>
            <label>Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254}
                autoComplete="email" required />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn primary block" disabled={busy || wait > 0}>
              {wait > 0 ? `Try again in ${wait}s` : busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        <p className="small"><Link className="link-a" to="/login">Back to log in</Link></p>
      </section>
    </AuthShell>
  )
}
