import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import MapPage from './pages/MapPage'
import LoginPage from './pages/LoginPage'
import PrivacyPage from './pages/PrivacyPage'

export default function App() {
  const auth = useAuth()
  return (
    <Routes>
      <Route path="/" element={<MapPage auth={auth} />} />
      <Route path="/login" element={<LoginPage auth={auth} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      <Route path="/privacy" element={<PrivacyPage />} />
    </Routes>
  )
}
