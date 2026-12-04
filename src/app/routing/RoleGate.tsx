import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import type { UserRole } from '../auth/types'
import { roleRoutes } from './roleRoutes'

export function RoleGate({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuth()
  const loc = useLocation()

  if (!initialized) {
    return null
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  }

  return <>{children}</>
}

/** Enforce per-route `roles` so hidden pages cannot be opened by URL. */
export function RouteRoleGate({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[]
  children: ReactNode
}) {
  const { user } = useAuth()
  const role = user?.role
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to={roleRoutes.defaultPath(role)} replace />
  }
  return <>{children}</>
}

