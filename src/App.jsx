import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import MapPage from './pages/MapPage'
import LoginPage from './pages/LoginPage'
import PrivacyPage from './pages/PrivacyPage'
import ActivityPage from './pages/ActivityPage'

export default function App() {
  const auth = useAuth()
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
