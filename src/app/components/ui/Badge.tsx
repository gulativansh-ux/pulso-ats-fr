import type { HTMLAttributes } from 'react'
import { cn } from '../../ui/cn'

type BadgeKind =
  | 'default'
  | 'active'
  | 'paused'
  | 'closed'
  | 'archived'
  | 'deactivated'
  | 'high'
  | 'medium'
  | 'low'
  | 'info'
  | 'purple'
  | 'cyan'
  | 'rejected'
  | 'scheduled'
  | 'pending'

export function Badge({
  children,
  kind = 'default',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { kind?: BadgeKind }) {
  return (
    <span className={cn('badge', `badge-${kind}`, className)} {...props}>
      {children}
    </span>
  )
}

export function urgencyBadgeKind(urgency: string): BadgeKind {
  const u = urgency.toLowerCase()
  if (u === 'high') return 'high'
  if (u === 'low') return 'low'
  return 'medium'
}

export function jobStatusBadgeKind(status: string): BadgeKind {
  const s = status.toLowerCase()
  if (s === 'accepted' || s === 'active' || s === 'completed') return 'active'
  if (s === 'pending' || s === 'review') return 'pending'
  if (s === 'paused') return 'paused'
  if (s === 'closed' || s === 'archived') return 'closed'
  return 'default'
}
