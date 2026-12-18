import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { CapabilitiesProvider } from './context/CapabilitiesContext'
import Navbar from './components/Navbar'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import AppDetail from './pages/AppDetail'

export default function App() {
  return (
    <AuthProvider>
      <CapabilitiesProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/app/:id" element={<AppDetail />} />
        </Routes>
      </BrowserRouter>
      </CapabilitiesProvider>
    </AuthProvider>
  )
}
