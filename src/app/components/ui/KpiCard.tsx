import type { ReactNode } from 'react'

type KpiCardProps = {
  label: string
  value: string | number
  delta?: string
  deltaDirection?: 'up' | 'down'
  icon?: ReactNode
  glowColor?: string
}

export function KpiCard({
  label,
  value,
  delta,
  deltaDirection,
  icon,
  glowColor = 'var(--accent-primary)',
}: KpiCardProps) {
  return (
    <div className="kpi-card">
      <div
        className="kpi-card-glow"
        style={{ background: glowColor, top: -16, right: -16 }}
        aria-hidden
      />
      <div className="kpi-label">{label}</div>
      <div className="kpi-value gradient">{value}</div>
      {delta ? (
        <div className="kpi-delta">
          {deltaDirection === 'up' ? <span className="up">↑</span> : null}
          {deltaDirection === 'down' ? <span className="down">↓</span> : null}
          {delta}
        </div>
      ) : null}
      {icon ? <div className="kpi-icon">{icon}</div> : null}
    </div>
  )
}
