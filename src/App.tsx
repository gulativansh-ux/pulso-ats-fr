import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ClarityRouteTracker } from './app/analytics/ClarityRouteTracker'
import { AuthProvider } from './app/auth/AuthContext'
import { ThemeProvider } from './app/theme/ThemeContext'
import { useAuth } from './app/auth/AuthContext'
import { JobRequestsProvider } from './app/jobRequests/JobRequestsContext'
import { NotificationToasts } from './app/jobRequests/NotificationToasts'
import { CandidateInsertedSseListener } from './app/notifications/CandidateInsertedSseListener'
import { AppLayout } from './app/layout/AppLayout'
import { LinkedInCookieProvider } from './app/shared/LinkedInCookieContext'
import { ToastProvider } from './app/ui/Toast'
import { LoginPage } from './app/pages/LoginPage'
import { NotFoundPage } from './app/pages/NotFoundPage'
import { PublicCandidateSharePage } from './app/pages/PublicCandidateSharePage'
import { RoleGate, RouteRoleGate } from './app/routing/RoleGate'
import { roleRoutes } from './app/routing/roleRoutes'

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <ClarityRouteTracker />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/share/candidate/:shareToken"
          element={<PublicCandidateSharePage />}
        />

        <Route
          path="/"
          element={
            <RoleGate>
              <JobRequestsProvider>
                <LinkedInCookieProvider>
                  <ToastProvider>
                    <AppLayout />
                    <NotificationToasts />
                    <CandidateInsertedSseListener />
                  </ToastProvider>
                </LinkedInCookieProvider>
              </JobRequestsProvider>
            </RoleGate>
          }
        >
          <Route index element={<Navigate to="/app" replace />} />
          <Route path="app" element={<RoleDefaultRedirect />} />
          <Route path="recruiter/requests/new" element={<Navigate to="/requests/new" replace />} />
          <Route path="recruiter/jobs" element={<Navigate to="/jobs" replace />} />
          <Route path="jobs/new" element={<JobsNewRedirect />} />
          {roleRoutes.routes().map((r) => (
            <Route
              key={r.path}
              path={r.path}
              element={<RouteRoleGate allowedRoles={r.roles}>{r.element}</RouteRoleGate>}
            />
          ))}
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthProvider>
    </ThemeProvider>
  )
}

function RoleDefaultRedirect() {
  const { user } = useAuth()
  return <Navigate to={roleRoutes.defaultPath(user?.role ?? undefined)} replace />
}

/** Legacy URL: open create-job flow on /jobs (modal), preserving router state. */
function JobsNewRedirect() {
  const location = useLocation()
  return <Navigate to="/jobs" replace state={location.state} />
}

