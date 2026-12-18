import { createContext, useContext, useEffect, useState } from 'react'
import { API_BASE_URL } from '../config'

const Capabilities = createContext(null)

export function CapabilitiesProvider({ children }) {
  const [docker, setDocker] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/capabilities`, { signal: controller.signal })
        if (response.ok) setDocker((await response.json()).docker === true)
      } catch (error) {
        if (error.name !== 'AbortError') setDocker(null)
      }
    }
    refresh()
    const interval = setInterval(refresh, 15000)
    return () => { controller.abort(); clearInterval(interval) }
  }, [])
  return <Capabilities.Provider value={docker}>{children}</Capabilities.Provider>
}

export const useDockerCapability = () => useContext(Capabilities)
