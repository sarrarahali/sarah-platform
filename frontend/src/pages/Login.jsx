import { useState } from 'react'
import axios from 'axios'
import { useAuth } from '../context/AuthContext'
import { useNavigate, Link } from 'react-router-dom'
import { API_BASE_URL } from '../config'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/login`, {
        email: email.trim(),
        password
      }, { timeout: 8000 })
      login(res.data.token)
      navigate('/dashboard')
    } catch (err) {
      if (!err.response) {
        setError('Serveur Backend (port 3000) injoignable. Vérifiez que le backend tourne sur EC2.')
      } else {
        setError(err.response?.data?.error || 'Email ou mot de passe incorrect')
      }
    }
    setLoading(false)
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f5f7fa'
    }}>
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '16px',
        padding: '2.5rem',
        width: '100%',
        maxWidth: '400px',
        boxShadow: '0 4px 6px rgba(0,0,0,0.05)'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <span style={{
            background: '#7c3aed',
            color: 'white',
            padding: '4px 14px',
            borderRadius: '8px',
            fontSize: '1.4rem',
            fontWeight: '700'
          }}>ND</span>
          <h2 style={{ marginTop: '1rem', fontSize: '1.5rem', color: '#1a1a2e' }}>Connexion</h2>
          <p style={{ color: '#888', marginTop: '0.5rem' }}>Bienvenue sur NexusDeploy</p>
        </div>

        {error && (
          <div style={{
            background: '#fff5f5',
            border: '1px solid #fc8181',
            color: '#e53e3e',
            padding: '0.75rem',
            borderRadius: '8px',
            marginBottom: '1rem',
            fontSize: '0.9rem'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ color: '#555', fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>
              Email
            </label>
            <input
              type="email"
              placeholder="vous@exemple.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ color: '#555', fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>
              Mot de passe
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                style={{ paddingRight: '3rem' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '8px',
                  background: 'transparent',
                  border: 'none',
                  color: '#64748b',
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
              >
                {showPassword ? 'Masquer' : 'Voir'}
              </button>
            </div>
          </div>
          <button type="submit" style={{
            width: '100%',
            background: loading ? '#5b21b6' : '#7c3aed',
            color: 'white',
            padding: '0.75rem',
            borderRadius: '8px',
            fontSize: '1rem',
            fontWeight: '600'
          }}>
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', color: '#888', fontSize: '0.9rem' }}>
          Pas de compte ?{' '}
          <Link to="/register" style={{ color: '#7c3aed' }}>S'inscrire</Link>
        </p>
      </div>
    </div>
  )
}
