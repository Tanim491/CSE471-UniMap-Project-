import { createContext, useContext, useState, useEffect } from 'react'
import api from '../api/client'
import { resetProgramCatalog } from '../hooks/useProgramCatalog'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('unimap_token')
    if (!token) {
      setLoading(false)
      return
    }
    api
      .get('/api/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => localStorage.removeItem('unimap_token'))
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const res = await api.post('/api/auth/login', { email, password })
    localStorage.setItem('unimap_token', res.data.access_token)
    resetProgramCatalog()
    setUser(res.data.user)
    return res.data.user
  }

  const logout = () => {
    localStorage.removeItem('unimap_token')
    resetProgramCatalog()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
