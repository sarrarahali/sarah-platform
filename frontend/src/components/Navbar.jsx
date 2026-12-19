import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDockerCapability } from '../context/CapabilitiesContext'

export default function Navbar() {
  const { token, logout } = useAuth()
  const docker = useDockerCapability()

  let userEmail = ''
  if (token) {
    try {
      userEmail = JSON.parse(atob(token.split('.')[1])).email || ''
    } catch (e) {
      userEmail = ''
    }
  }

  return (
    <nav style={{
      background: '#fff',
      borderBottom: '0.5px solid #e5e7eb',
      padding: '0 24px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      height: '50px',
      position: 'sticky',
      top: 0,
      zIndex: 100
    }}>
      <Link to="/dashboard" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        textDecoration: 'none'
      }}>
        <div style={{
          width: '28px',
          height: '26px',
          background: '#7c3aed',
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: '11px',
          fontWeight: '700'
        }}>ND</div>
        <span style={{ fontSize: '14px', fontWeight: '600', color: '#111' }}>NexusDeploy</span>
      </Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {token ? (
          <>
            {docker === true && <a
              href={`http://${window.location.hostname}:3001/dashboards`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: '12px',
                color: '#7c3aed',
                border: '0.5px solid #c4b5fd',
                padding: '4px 10px',
                borderRadius: '6px',
                background: '#f5f3ff',
                textDecoration: 'none',
                fontWeight: '500',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              📊 Grafana
            </a>}
            <div style={{ width: '0.5px', height: '14px', background: '#e5e7eb' }} />
            {userEmail && (
              <>
                <span style={{ fontSize: '12px', color: '#888' }}>{userEmail}</span>
                <div style={{ width: '0.5px', height: '14px', background: '#e5e7eb' }} />
              </>
            )}
            <button onClick={logout} style={{
              fontSize: '12px',
              color: '#555',
              border: '0.5px solid #e5e7eb',
              padding: '4px 12px',
              borderRadius: '6px',
              background: '#fff',
              cursor: 'pointer'
            }}>
              Déconnexion
            </button>
          </>
        ) : (
          <Link to="/login" style={{ color: '#7c3aed', fontSize: '13px', fontWeight: '500', textDecoration: 'none' }}>
            Connexion
          </Link>
        )}
      </div>
    </nav>
  )
}
