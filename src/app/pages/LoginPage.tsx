import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { roleRoutes } from '../routing/roleRoutes'
import { Button } from '../components/login/Button'
import { FullLogo } from '../components/login/FullLogo'
import { LoginThemeToggle } from '../theme/LoginThemeToggle'
import './login.css'

export function LoginPage() {
  const { user, loginWithCredentials } = useAuth()
  if (user) return <Navigate to={roleRoutes.defaultPath(user.role)} replace />

  return (
    <div className="login-page-root">
      <div className="login-top-bar">
        <LoginThemeToggle />
      </div>
      <div className="login-shell">
        <div className="login-form-side">
          <SignInForm onLogin={loginWithCredentials} />
        </div>
        <div className="login-art-side">
          <div className="art-inner">
            <div className="eyebrow">RECRUITER WORKSPACE</div>
            <div className="art-quote">
              Built to keep
              <br />
              your pipeline moving<span className="dot">.</span>
            </div>
            <p className="art-sub">
              Internal recruiter access — full visibility across every client, job, and
              candidate in flight.
            </p>
            <div className="callouts">
              <div className="callout-card" style={{ top: 0, left: 0 }}>
                <strong>41 candidates</strong>
                <br />
                <span>in flight</span>
              </div>
              <div className="callout-card" style={{ top: 60, left: 120 }}>
                <strong>14 open</strong>
                <br />
                <span>jobs</span>
              </div>
              <div className="callout-card" style={{ top: 130, left: 30 }}>
                <strong>4 clients</strong>
                <br />
                <span>active</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function SignInForm({
  onLogin,
}: {
  onLogin: (login: string, password: string) => Promise<void>
}) {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errs, setErrs] = useState<{ login?: string; password?: string }>({})
  const [apiError, setApiError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const errors: { login?: string; password?: string } = {}
    const trimmedLogin = login.trim()
    if (!trimmedLogin) errors.login = 'Required'
    if (!password) errors.password = 'Required'
    setErrs(errors)
    if (Object.keys(errors).length > 0) return

    setLoading(true)
    setApiError(null)
    try {
      await onLogin(trimmedLogin, password)
    } catch (err) {
      setApiError((err as Error)?.message ?? 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-form">
      <FullLogo />
      <div className="login-form-spacer" />
      <div className="login-form-title">
        Sign in to the
        <br />
        ATS<span className="dot">.</span>
      </div>
      <div className="login-form-sub">Recruiter &amp; admin access</div>

      <form onSubmit={submit}>
        {apiError ? <div className="api-error">{apiError}</div> : null}

        <div className="field">
          <label className="label" htmlFor="login-identifier">
            Email or username
          </label>
          <input
            id="login-identifier"
            className={`input ${errs.login ? 'invalid' : ''}`}
            type="text"
            name="username"
            autoComplete="username"
            placeholder="you@firm.com or janesmith"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoFocus
          />
          {errs.login ? <div className="error-text">{errs.login}</div> : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="login-password">
            Password
          </label>
          <div className="pw-wrap">
            <input
              id="login-password"
              className={`input ${errs.password ? 'invalid' : ''}`}
              type={showPw ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="pw-toggle"
              onClick={() => setShowPw((s) => !s)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errs.password ? <div className="error-text">{errs.password}</div> : null}
        </div>

        <div className="row-between remember-row">
          <label
            className={`toggle ${remember ? 'on' : ''}`}
            onClick={() => setRemember((r) => !r)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                setRemember((r) => !r)
              }
            }}
            role="switch"
            aria-checked={remember}
            tabIndex={0}
          >
            <span className="toggle-track">
              <span className="toggle-thumb" />
            </span>
            <span className="toggle-label">Keep me signed in</span>
          </label>
        </div>

        <Button
          variant="primary"
          type="submit"
          disabled={loading}
          iconRight={!loading ? <ArrowRight size={16} strokeWidth={2.25} /> : undefined}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>

     
      </form>
    </div>
  )
}


