import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth, WELCOME_KEY } from './hooks/useAuth'
import { authLinkError } from './lib/supabase'
import { useToast } from './components/Toasts'
import MapPage from './pages/MapPage'
import LoginPage from './pages/LoginPage'
import PrivacyPage from './pages/PrivacyPage'
import ActivityPage from './pages/ActivityPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SetPasswordPage from './pages/SetPasswordPage'
import ProfilePage from './pages/ProfilePage'

export default function App() {
  const auth = useAuth()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  // Welcome message right after someone signs in
  useEffect(() => {
    if (!auth.ready || !auth.profile) return
    let flagged = false
    try {
      flagged = sessionStorage.getItem(WELCOME_KEY) === '1'
      if (flagged) sessionStorage.removeItem(WELCOME_KEY)
    } catch { /* private mode */ }
    if (flagged) toast.info(`Welcome, ${auth.profile.display_name}!`)
  }, [auth.ready, auth.profile, toast])

  // Arrived through a password-reset link: they must choose a new password before doing anything else
  useEffect(() => {
    if (!auth.ready || !auth.recovery) return
    if (!auth.user) { auth.finishRecovery(); return } // the link didn't give a session (expired or used)
    if (location.pathname !== '/reset-password') navigate('/reset-password', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.ready, auth.recovery, auth.user, location.pathname])

  // Opened an emailed link that has expired or was already used
  useEffect(() => {
    if (!authLinkError || location.pathname === '/reset-password') return
    toast.error('That email link has expired or was already used. Please request a new one.')
    navigate('/forgot-password', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // An invited admin must choose their own password first; an expired invite is signed out
  useEffect(() => {
    if (!auth.ready || !auth.invite?.pending || auth.recovery) return
    const expired = auth.invite.expires_at && new Date(auth.invite.expires_at) < new Date()
    if (expired) {
      auth.signOut()
      toast.error('Your admin invite has expired. Ask the owner to send you a new one.')
      navigate('/login', { replace: true })
      return
    }
    if (location.pathname !== '/set-password') navigate('/set-password', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.ready, auth.invite, location.pathname])

  // Connection lost / restored
  useEffect(() => {
    const offline = () => toast.error('You’re offline. Changes can’t be saved until your connection is back.')
    const online = () => toast.info('You’re back online.')
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => { window.removeEventListener('offline', offline); window.removeEventListener('online', online) }
  }, [toast])

  return (
    <Routes>
      <Route path="/" element={<MapPage auth={auth} />} />
      <Route path="/login" element={<LoginPage auth={auth} />} />
      <Route path="/set-password" element={<SetPasswordPage auth={auth} />} />
      <Route path="/profile" element={<ProfilePage auth={auth} />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage auth={auth} />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/activity" element={<ActivityPage auth={auth} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
