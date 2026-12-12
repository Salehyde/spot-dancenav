import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, WELCOME_KEY } from './hooks/useAuth'
import { useToast } from './components/Toasts'
import MapPage from './pages/MapPage'
import LoginPage from './pages/LoginPage'
import PrivacyPage from './pages/PrivacyPage'
import ActivityPage from './pages/ActivityPage'

export default function App() {
  const auth = useAuth()
  const toast = useToast()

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
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/activity" element={<ActivityPage auth={auth} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
