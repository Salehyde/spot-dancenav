import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkDisplayName, checkEmail, checkPassword } from '../lib/validation'
import { friendlyError, isNetworkError } from '../lib/errors'
import { formatDMY } from '../lib/format'
import { useToast } from '../components/Toasts'
import PasswordChecklist from '../components/PasswordChecklist'

const ROLE_LABEL = { member: 'Member', admin: 'Admin', superadmin: 'Owner' }

function Shell({ children }) {
  return (
    <div className="login-page">
      <header className="topbar">
        <Link to="/" className="back">← Back to map</Link>
        <h1>Dance Spots SG</h1>
      </header>
      <main className="login-main profile-main">{children}</main>
    </div>
  )
}

export default function ProfilePage({ auth }) {
  const toast = useToast()
  const user = auth.user
  const providers = user?.app_metadata?.providers ?? (user?.app_metadata?.provider ? [user.app_metadata.provider] : [])
  const hasPassword = providers.includes('email')
  const hasGoogle = providers.includes('google')

  // display name
  const [name, setName] = useState('')
  const [nameErr, setNameErr] = useState('')
  const [nameBusy, setNameBusy] = useState(false)
  useEffect(() => { if (auth.profile) setName(auth.profile.display_name) }, [auth.profile])

  // email
  const [newEmail, setNewEmail] = useState('')
  const [emailErr, setEmailErr] = useState('')
  const [emailMsg, setEmailMsg] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)

  // password
  const [current, setCurrent] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwErr, setPwErr] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const pwCheck = checkPassword(pw, { email: user?.email })

  if (!auth.ready) return <Shell><p className="muted">Loading…</p></Shell>
  if (!user) return <Navigate to="/login" replace />

  async function saveName(e) {
    e.preventDefault()
    setNameErr('')
    const c = checkDisplayName(name)
    if (!c.ok) return setNameErr(c.message)
    if (c.value === auth.profile?.display_name) return setNameErr('That’s already your name.')
    setNameBusy(true)
    const { error } = await supabase.rpc('update_my_display_name', { new_name: c.value })
    setNameBusy(false)
    if (error) return setNameErr(friendlyError(error, error.message))
    await auth.refresh()
    toast.success(`Your name is now “${c.value}”.`)
  }

  async function saveEmail(e) {
    e.preventDefault()
    setEmailErr(''); setEmailMsg('')
    const c = checkEmail(newEmail)
    if (!c.ok) return setEmailErr(c.message)
    if (c.value === user.email?.toLowerCase()) return setEmailErr('That’s already your email address.')
    setEmailBusy(true)
    const { error } = await supabase.auth.updateUser({ email: c.value }, { emailRedirectTo: window.location.origin })
    setEmailBusy(false)
    if (error) {
      return setEmailErr(isNetworkError(error) ? friendlyError(error) : 'We couldn’t change to that address. Please try a different one.')
    }
    setEmailMsg(`We’ve sent a confirmation link to ${c.value}. You may also be asked to confirm from your current address. Your email changes once the link is confirmed.`)
    setNewEmail('')
  }

  async function savePassword(e) {
    e.preventDefault()
    setPwErr('')
    if (!current) return setPwErr('Enter your current password.')
    if (!pwCheck.ok) return setPwErr('Choose a password that meets every rule below.')
    if (pw !== pw2) return setPwErr('The two new passwords don’t match.')
    if (pw === current) return setPwErr('Your new password must be different from the current one.')

    setPwBusy(true)
    // Re-check the current password first, so a borrowed, unlocked device can't be used to take over the account
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: current })
    if (check.error) {
      setPwBusy(false)
      return setPwErr(isNetworkError(check.error) ? friendlyError(check.error) : 'Your current password isn’t correct.')
    }
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) {
      setPwBusy(false)
      return setPwErr(friendlyError(error, error.message))
    }
    await supabase.auth.signOut({ scope: 'others' }) // log out every other device
    setPwBusy(false)
    setCurrent(''); setPw(''); setPw2('')
    toast.success('Password updated. Other devices have been logged out.')
  }

  const methods = [hasPassword && 'Email and password', hasGoogle && 'Google'].filter(Boolean).join(' and ')

  return (
    <Shell>
      <h1>Your profile</h1>

      <section className="login-card">
        <h2>Account</h2>
        <dl className="kv">
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          {user.new_email && <div><dt>Waiting for confirmation</dt><dd>{user.new_email}</dd></div>}
          <div><dt>Role</dt><dd>{ROLE_LABEL[auth.profile?.role] ?? 'Member'}</dd></div>
          {auth.profile?.created_at && <div><dt>Member since</dt><dd>{formatDMY(auth.profile.created_at)}</dd></div>}
          <div><dt>You sign in with</dt><dd>{methods || 'Email'}</dd></div>
        </dl>
      </section>

      <section className="login-card">
        <h2>Display name</h2>
        <p className="muted small">Shown as “Posted by” on spots you add. Renaming updates your existing spots too.</p>
        <form onSubmit={saveName} noValidate>
          <label>Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="nickname" />
          </label>
          {nameErr && <p className="error" role="alert">{nameErr}</p>}
          <button className="btn primary block" disabled={nameBusy}>{nameBusy ? 'Saving…' : 'Save name'}</button>
        </form>
      </section>

      {hasPassword ? (
        <>
          <section className="login-card">
            <h2>Email address</h2>
            <p className="muted small">We’ll send a confirmation link to the new address. Nothing changes until you confirm it.</p>
            <form onSubmit={saveEmail} noValidate>
              <label>New email
                <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} maxLength={254} autoComplete="email" />
              </label>
              {emailErr && <p className="error" role="alert">{emailErr}</p>}
              {emailMsg && <p className="success">{emailMsg}</p>}
              <button className="btn primary block" disabled={emailBusy}>{emailBusy ? 'Sending…' : 'Change email'}</button>
            </form>
          </section>

          <section className="login-card">
            <h2>Password</h2>
            <form onSubmit={savePassword} noValidate>
              <label>Current password
                <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
              </label>
              <label>New password
                <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={128} autoComplete="new-password" />
              </label>
              <PasswordChecklist rules={pwCheck.rules} />
              <label>Confirm new password
                <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} maxLength={128} autoComplete="new-password" />
              </label>
              {pwErr && <p className="error" role="alert">{pwErr}</p>}
              <button className="btn primary block" disabled={pwBusy}>{pwBusy ? 'Saving…' : 'Change password'}</button>
            </form>
            <p className="muted small">Forgot your current password? <Link className="link-a" to="/forgot-password">Reset it by email</Link>.</p>
          </section>
        </>
      ) : (
        <section className="login-card">
          <h2>Email and password</h2>
          <p className="muted">
            You sign in with Google, so your email address and password are managed in your Google account settings.
          </p>
        </section>
      )}
    </Shell>
  )
}
