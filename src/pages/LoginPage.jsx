import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkDisplayName, checkEmail, checkPassword } from '../lib/validation'
import PasswordChecklist from '../components/PasswordChecklist'
import { explainLoginError } from '../lib/errors'

function MemberCard({ auth, onDone }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const pwCheck = checkPassword(password, { email, name })

  async function submit(e) {
    e.preventDefault()
    setError(''); setMsg(''); setBusy(true)
    try {
      const em = checkEmail(email)
      if (!em.ok) throw new Error(em.message)

      if (mode === 'login') {
        if (!password) throw new Error('Enter your password.')
        const { error } = await auth.signIn(em.value, password)
        if (error) throw error
        onDone()
      } else {
        const nm = checkDisplayName(name)
        if (!nm.ok) throw new Error(nm.message)
        if (!pwCheck.ok) throw new Error('Choose a password that meets every rule below.')
        const { data, error } = await auth.signUp(em.value, password, nm.value)
        if (error) throw error
        if (data.session) onDone()
        else setMsg('Check your email to confirm your account, then log in.')
      }
    } catch (err) {
      setError(explainLoginError(err))
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    const { error } = await auth.signInWithGoogle()
    if (error) setError(error.message)
  }

  return (
    <section className="login-card">
      <h2>Member</h2>
      <p className="muted">Save your favourite spots and find them again later.</p>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''}
          onClick={() => { setMode('login'); setError(''); setMsg('') }}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''}
          onClick={() => { setMode('signup'); setError(''); setMsg('') }}>Sign up</button>
      </div>

      <button type="button" className="btn google" onClick={google}>Continue with Google</button>
      <div className="divider">or use email</div>

      <form onSubmit={submit} noValidate>
        {mode === 'signup' && (
          <label>Display name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="nickname" required />
          </label>
        )}
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254}
            autoComplete="email" required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
        </label>
        {mode === 'signup' && <PasswordChecklist rules={pwCheck.rules} />}
        {mode === 'login' && (
          <p className="small"><Link className="link-a" to="/forgot-password">Forgot your password?</Link></p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {msg && <p className="success">{msg}</p>}
        <button className="btn primary block" disabled={busy}>{mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
    </section>
  )
}

function AdminCard({ auth, onDone, holdRedirect }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError(''); setBusy(true)
    holdRedirect.current = true // stop the page redirecting before we've checked the role
    try {
      const em = checkEmail(email)
      if (!em.ok) throw new Error(em.message)
      if (!password) throw new Error('Enter your password.')
      const { data, error } = await auth.signIn(em.value, password)
      if (error) throw error
      const { data: prof } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
      if (!['admin', 'superadmin'].includes(prof?.role)) {
        await auth.signOut()
        throw new Error('This account does not have admin access. Members can use the Member card.')
      }
      holdRedirect.current = false
      onDone()
    } catch (err) {
      setError(explainLoginError(err))
    } finally {
      holdRedirect.current = false
      setBusy(false)
    }
  }

  return (
    <section className="login-card admin">
      <h2>Admin</h2>
      <p className="muted">Add and edit spots. Admin access is by invitation only.</p>
      <form onSubmit={submit} noValidate>
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254}
            autoComplete="email" required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128}
            autoComplete="current-password" required />
        </label>
        <p className="small"><Link className="link-a" to="/forgot-password">Forgot your password?</Link></p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>Log in as admin</button>
      </form>
      <p className="muted small">
        Signed up with Google, or already have a member account? Use the Member card instead.
        You'll still be recognised as an admin.
      </p>
    </section>
  )
}

export default function LoginPage({ auth }) {
  const navigate = useNavigate()
  const holdRedirect = useRef(false)

  useEffect(() => {
    if (auth.user && !holdRedirect.current) navigate('/', { replace: true })
  }, [auth.user, navigate])

  return (
    <div className="login-page">
      <header className="topbar">
        <Link to="/" className="back">← Back to map</Link>
        <h1>Dance Spots SG</h1>
      </header>
      <main className="login-main">
        <h1>Log in</h1>
        <p>Choose how you're signing in.</p>
        <div className="login-cards">
          <MemberCard auth={auth} onDone={() => navigate('/')} />
          <AdminCard auth={auth} onDone={() => navigate('/')} holdRedirect={holdRedirect} />
        </div>
      </main>
    </div>
  )
}
