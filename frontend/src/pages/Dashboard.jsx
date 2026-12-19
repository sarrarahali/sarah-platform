import { useState, useEffect } from 'react'
import axios from 'axios'
import { useAuth } from '../context/AuthContext'
import { useNavigate, Link } from 'react-router-dom'
import { API_BASE_URL } from '../config'
import { useDockerCapability } from '../context/CapabilitiesContext'

export default function Dashboard() {
  const docker = useDockerCapability()
  const [apps, setApps] = useState([])
  const [name, setName] = useState('')
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [zipError, setZipError] = useState('')
  const [gitUrl, setGitUrl] = useState('')
  const [gitName, setGitName] = useState('')
  const [gitLoading, setGitLoading] = useState(false)
  const [gitError, setGitError] = useState('')
  const [apiOffline, setApiOffline] = useState(false)
  const { token, logout } = useAuth()
  const navigate = useNavigate()

  const fetchApps = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/apps`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 8000
      })
      setApps(res.data.apps || [])
      setApiOffline(false)
    } catch (err) {
      if (err.response?.status === 401) {
        logout()
        navigate('/login')
      } else if (!err.response) {
        setApiOffline(true)
      }
    }
  }

  useEffect(() => {
    if (!token) navigate('/login')
    else fetchApps()
    const interval = setInterval(fetchApps, 10000)
    return () => clearInterval(interval)
  }, [token])

  const timeAgo = (dateStr) => {
    const diff = Math.floor((new Date() - new Date(dateStr)) / 1000)
    if (diff < 60) return `il y a ${diff}s`
    if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`
    if (diff < 86400) return `il y a ${Math.floor(diff / 3600)}h`
    return `il y a ${Math.floor(diff / 86400)}j`
  }

  const translateStatus = (status) => {
    if (status === 'running') return 'En cours'
    if (status === 'failed') return 'Échouée'
    if (status === 'building') return 'Construction...'
    if (status === 'stopped') return 'Arrêtée'
    if (status === 'created') return 'Créée'
    return status
  }

  const running = apps.filter(a => a.status === 'running').length
  const failed = apps.filter(a => a.status === 'failed').length

  const createApp = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    setZipError('')
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/apps`,
        { name: name.trim() },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      )
      const appId = res.data.app.id
      if (file) {
        const formData = new FormData()
        formData.append('file', file)
        await axios.post(
          `${API_BASE_URL}/api/apps/${appId}/upload`,
          formData,
          { headers: { Authorization: `Bearer ${token}` }, timeout: 30000 }
        )
      }
      setName('')
      setFile(null)
      setApiOffline(false)
      if (file) navigate(`/app/${appId}`)
      else fetchApps()
    } catch (err) {
      if (err.response?.status === 401) {
        logout()
        navigate('/login')
      } else if (!err.response) {
        setApiOffline(true)
        setZipError("Impossible de contacter l’API. Vérifiez que NexusDeploy est démarré.")
      } else {
        setZipError(err.response?.data?.error || "Erreur lors de la création ou de l'envoi de l'archive ZIP.")
      }
    }
    setLoading(false)
  }

  const deployFromGit = async (e) => {
    e.preventDefault()
    if (!gitUrl.trim() || !gitName.trim()) return
    setGitLoading(true)
    setGitError('')
    let createdAppId = null
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/apps`,
        { name: gitName.trim() },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      )
      createdAppId = res.data.app.id
      await axios.post(
        `${API_BASE_URL}/api/apps/${createdAppId}/git`,
        { repoUrl: gitUrl.trim() },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 }
      )
      setGitUrl('')
      setGitName('')
      setApiOffline(false)
      navigate(`/app/${createdAppId}`)
    } catch (err) {
      if (createdAppId && err.response?.status === 400) {
        try {
          await axios.delete(`${API_BASE_URL}/api/apps/${createdAppId}`, {
            headers: { Authorization: `Bearer ${token}` }
          })
        } catch (cleanupErr) {}
      }
      if (err.response?.status === 401) {
        logout()
        navigate('/login')
      } else if (!err.response) {
        setApiOffline(true)
        setGitError("Impossible de contacter l’API. Vérifiez que NexusDeploy est démarré.")
      } else {
        setGitError(err.response?.data?.error || "Erreur : vérifiez que le dépôt GitHub existe et qu'il est bien public.")
      }
      fetchApps()
    }
    setGitLoading(false)
  }

  const deleteApp = async (id) => {
    if (!window.confirm('Voulez-vous vraiment supprimer cette application et arrêter ses conteneurs ?')) return
    try {
      await axios.delete(`${API_BASE_URL}/api/apps/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      fetchApps()
    } catch (err) {
      alert("Erreur lors de la suppression de l'application")
    }
  }

  const statusColor = (status) => {
    if (status === 'running') return '#22c55e'
    if (status === 'failed') return '#e53e3e'
    if (status === 'building') return '#f59e0b'
    if (status === 'stopped') return '#f59e0b'
    return '#ccc'
  }

  const badgeStyle = (status) => {
    const base = { fontSize: '10px', padding: '2px 8px', borderRadius: '10px' }
    if (status === 'running') return { ...base, background: '#f0fdf4', color: '#16a34a' }
    if (status === 'failed') return { ...base, background: '#fff5f5', color: '#e53e3e' }
    if (status === 'building') return { ...base, background: '#fffbeb', color: '#d97706' }
    if (status === 'stopped') return { ...base, background: '#fef3c7', color: '#d97706' }
    return { ...base, background: '#f5f5f5', color: '#888' }
  }

  const getStackBadge = (structure) => {
    if (!structure) return null
    try {
      const s = typeof structure === 'string' ? JSON.parse(structure) : structure
      const tech = s.frontend?.framework || s.backend?.framework || s.type
      if (!tech) return null
      return (
        <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}>
          {tech}
        </span>
      )
    } catch (e) {
      return null
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6f8' }}>
      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '24px 20px' }}>

        {apiOffline && (
          <div style={{
            background: '#fffbeb',
            border: '1px solid #f59e0b',
            color: '#92400e',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '16px',
            fontSize: '12.5px',
            lineHeight: '1.5'
          }}>
            <strong>API injoignable :</strong> Vérifiez le terminal du backend et l’état de PostgreSQL sur <code>http://localhost:3000/health</code>.
          </div>
        )}

        {/* Statistiques */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '20px' }}>
          {[
            { label: 'Total applications', value: apps.length, color: '#111' },
            { label: 'En cours', value: running, color: '#16a34a' },
            { label: 'Échouées', value: failed, color: '#e53e3e' }
          ].map((s, i) => (
            <div key={i} style={{
              background: '#fff', border: '0.5px solid #e5e7eb',
              borderRadius: '10px', padding: '14px 16px'
            }}>
              <div style={{ fontSize: '11px', color: '#888', marginBottom: '4px' }}>{s.label}</div>
              <div style={{ fontSize: '24px', fontWeight: '500', color: s.color }}>{s.value}</div>
            </div>
          ))}
        </div>

        {docker === false && <p role="status">Mode cloud : l’API et PostgreSQL sont hébergés sur Railway. Les déploiements ZIP/Git et leurs conteneurs nécessitent un moteur Docker dédié.</p>}
        {docker !== null && <div style={{
          background: '#fff', border: '0.5px solid #e5e7eb',
          borderRadius: '12px', padding: '16px', marginBottom: '20px'
        }}>
          <div style={{ fontSize: '12px', fontWeight: '500', color: '#555', marginBottom: '10px' }}>
            {docker ? 'Déployer via ZIP' : 'Enregistrer une application'}
          </div>
          {zipError && (
            <div style={{
              background: '#fff5f5', border: '0.5px solid #fca5a5',
              borderRadius: '7px', padding: '8px 12px', marginBottom: '10px',
              fontSize: '12px', color: '#e53e3e'
            }}>
              {zipError}
            </div>
          )}
          <form onSubmit={createApp} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <input
              type="text"
              placeholder="Nom de l'application"
              value={name}
              onChange={e => setName(e.target.value)}
              style={{
                flex: 1, minWidth: '150px', height: '34px',
                border: '0.5px solid #e5e7eb', borderRadius: '7px',
                padding: '0 10px', fontSize: '12px', background: '#fff'
              }}
              required
            />
            {docker && <label style={{
              height: '34px', display: 'flex', alignItems: 'center',
              padding: '0 12px', border: '0.5px solid #e5e7eb',
              borderRadius: '7px', cursor: 'pointer', fontSize: '12px',
              color: file ? '#7c3aed' : '#888', background: '#fafafa',
              whiteSpace: 'nowrap'
            }}>
              {file ? file.name : 'Choisir un fichier ZIP'}
              <input type="file" accept=".zip" onChange={e => setFile(e.target.files[0])} style={{ display: 'none' }} />
            </label>}
            <button type="submit" style={{
              height: '34px', background: loading ? '#5b21b6' : '#7c3aed',
              color: '#fff', border: 'none', borderRadius: '7px',
              padding: '0 16px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap'
            }}>
              {loading ? 'Enregistrement...' : docker ? 'Déployer' : 'Créer'}
            </button>
          </form>

          {docker && <><div style={{ fontSize: '12px', fontWeight: '500', color: '#555', marginBottom: '10px' }}>
            Déployer depuis GitHub
          </div>
          {gitError && (
            <div style={{
              background: '#fff5f5', border: '0.5px solid #fca5a5',
              borderRadius: '7px', padding: '8px 12px', marginBottom: '10px',
              fontSize: '12px', color: '#e53e3e'
            }}>
              {gitError}
            </div>
          )}
          <form onSubmit={deployFromGit} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Nom de l'application"
              value={gitName}
              onChange={e => setGitName(e.target.value)}
              style={{
                width: '140px', height: '34px',
                border: '0.5px solid #e5e7eb', borderRadius: '7px',
                padding: '0 10px', fontSize: '12px', background: '#fff'
              }}
              required
            />
            <input
              type="text"
              placeholder="https://github.com/utilisateur/depot"
              value={gitUrl}
              onChange={e => setGitUrl(e.target.value)}
              style={{
                flex: 1, minWidth: '200px', height: '34px',
                border: '0.5px solid #e5e7eb', borderRadius: '7px',
                padding: '0 10px', fontSize: '12px', background: '#fff'
              }}
              required
            />
            <button type="submit" style={{
              height: '34px', background: gitLoading ? '#333' : '#111',
              color: '#fff', border: 'none', borderRadius: '7px',
              padding: '0 16px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap'
            }}>
              {gitLoading ? 'Clonage...' : 'Cloner et déployer'}
            </button>
          </form></>}
        </div>}

        {/* Liste des applications */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: '500', color: '#111' }}>
            Mes applications ({apps.length})
          </span>
        </div>

        {apps.length === 0 && (
          <div style={{
            background: '#fff', border: '0.5px dashed #e5e7eb',
            borderRadius: '12px', padding: '40px',
            textAlign: 'center', color: '#aaa', fontSize: '13px'
          }}>
            Aucune application déployée pour le moment
          </div>
        )}

        {apps.map(app => {
          const publicUrl = app.status === 'running' ? app.url : null
          return (
            <div key={app.id} style={{
              background: '#fff',
              border: '0.5px solid #e5e7eb',
              borderLeft: `3px solid ${statusColor(app.status)}`,
              borderRadius: '0 10px 10px 0',
              padding: '12px 16px',
              marginBottom: '8px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '500', color: '#111' }}>{app.name}</span>
                  <span style={badgeStyle(app.status)}>{translateStatus(app.status)}</span>
                  {getStackBadge(app.structure)}
                </div>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <Link to={`/app/${app.id}`} style={{
                    fontSize: '11px', border: '0.5px solid #e5e7eb',
                    borderRadius: '5px', padding: '3px 10px',
                    background: '#fff', color: '#555', textDecoration: 'none'
                  }}>Détails</Link>
                  <button onClick={() => deleteApp(app.id)} style={{
                    fontSize: '11px', border: '0.5px solid #fca5a5',
                    borderRadius: '5px', padding: '3px 10px',
                    background: '#fff', color: '#e53e3e', cursor: 'pointer'
                  }}>Supprimer</button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {publicUrl && (
                  <a href={publicUrl} target="_blank" rel="noreferrer" style={{ fontSize: '11px', color: '#7c3aed' }}>
                    {publicUrl}
                  </a>
                )}
                {publicUrl && <div style={{ width: '0.5px', height: '10px', background: '#e5e7eb' }} />}
                <span style={{ fontSize: '11px', color: '#aaa' }}>
                  {app.status === 'building' ? 'Build en cours...' :
                   app.status === 'created' ? 'Pas encore déployée' :
                   `déployée ${timeAgo(app.created_at)}`}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
