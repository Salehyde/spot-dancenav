import { useState } from 'react'

export default function AuthModal({ onClose, auth }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError(''); setMsg(''); setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await auth.signIn(email, password)
        if (error) throw error
        onClose()
      } else {
        if (name.trim().length < 2) throw new Error('Enter the display name that will appear on your pins.')
        const { error } = await auth.signUp(email, password, name.trim())
        if (error) throw error
        setMsg('Account created. Confirm your email if asked, then wait for approval before you can add pins.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal small" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{mode === 'login' ? 'Admin login' : 'Request admin access'}</h2>
        {mode === 'signup' && (
          <label>Display name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
          </label>
        )}
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {msg && <p className="success">{msg}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{mode === 'login' ? 'Log in' : 'Request access'}</button>
        </div>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMsg('') }}>
          {mode === 'login' ? 'Need access? Request an admin account' : 'Already approved? Log in'}
        </button>
      </form>
    </div>
  )
}
