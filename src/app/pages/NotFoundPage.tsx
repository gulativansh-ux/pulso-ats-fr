import { Link } from 'react-router-dom'
import { Button } from '../ui/Button'

export function NotFoundPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'var(--bg-0)',
      }}
    >
      <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
        <div className="eyebrow">404</div>
        <div className="display display-sm" style={{ marginTop: 8 }}>
          Page not found<span className="accent-dot">.</span>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          The page you requested doesn’t exist.
        </p>
        <div style={{ marginTop: 20 }}>
          <Link to="/app">
            <Button variant="primary">Go to app</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
