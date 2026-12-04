import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiJson } from '../api/client'
import { clearDriveToken } from '../api/googleDrive'
import { clearClarityUser, setClarityUser } from '../../lib/clarity'
import { clearAuthTokens, getAccessToken, setAccessToken, setRefreshToken } from './authStorage'
import type { AuthUser, UserRole } from './types'

type AuthState = {
  user: AuthUser | null
  initialized: boolean
  loginWithCredentials: (login: string, password: string) => Promise<void>
  switchRole: (role: UserRole) => void
  patchUser: (patch: Partial<Pick<AuthUser, 'name' | 'email'>>) => void
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

import { AUTH_USER_STORAGE_KEY } from '../config/brandConfig'

const STORAGE_KEY = AUTH_USER_STORAGE_KEY

function loadUser(): AuthUser | null {
  try {
    if (!getAccessToken()) return null
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    setUser(loadUser())
    setInitialized(true)
  }, [])

  useEffect(() => {
    if (!initialized) return
    if (user) {
      setClarityUser({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      })
    } else {
      clearClarityUser()
    }
  }, [user, initialized])

  const loginWithCredentials = useCallback(async (login: string, password: string) => {
    const body = login.includes('@')
      ? { email: login, password }
      : { username: login, password }

    const res = await apiJson<{
      auth_user_id: string
      email: string
      name: string
      role: UserRole
      company_name?: string | null
      access_token: string
      refresh_token: string
    }>('/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify(body),
    })
    const next: AuthUser = {
      id: res.auth_user_id,
      email: res.email,
      name: res.name,
      role: res.role,
      company_name: res.company_name ?? null,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setAccessToken(res.access_token)
    setRefreshToken(res.refresh_token)
    setUser(next)
  }, [])

  const value = useMemo<AuthState>(() => {
    return {
      user,
      initialized,
      loginWithCredentials,
      switchRole: (role) => {
        if (!user) return
        const next: AuthUser = { ...user, role }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        setUser(next)
      },
      patchUser: (patch) => {
        if (!user) return
        const next: AuthUser = { ...user, ...patch }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        setUser(next)
      },
      logout: () => {
        localStorage.removeItem(STORAGE_KEY)
        clearAuthTokens()
        // Logout keeps the page, so the next person to sign in would otherwise get this Google Drive.
        clearDriveToken()
        clearClarityUser()
        setUser(null)
      },
    }
  }, [user, initialized, loginWithCredentials])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

