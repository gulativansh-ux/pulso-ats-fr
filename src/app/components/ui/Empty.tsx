import type { ReactNode } from 'react'

type EmptyProps = {
  title: string
  sub?: string
  action?: ReactNode
}

export function Empty({ title, sub, action }: EmptyProps) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {sub ? <div className="empty-sub">{sub}</div> : null}
      {action ? <div style={{ marginTop: 16 }}>{action}</div> : null}
    </div>
  )
}
