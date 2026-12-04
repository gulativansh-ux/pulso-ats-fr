import { ExternalLink } from 'lucide-react'
import { Button } from '../ui/Button'
import { useAuth } from '../auth/AuthContext'
import { canAcceptJobRequests } from '../auth/types'
import { cn } from '../ui/cn'
import type { JobRequestPending } from './JobRequestsContext'
import { urgencyLabel } from './JobRequestsContext'

type Props = {
  request: JobRequestPending
  onAccept: () => void
  onReject: () => void
  accepting?: boolean
  rejecting?: boolean
  className?: string
  otherPendingCount?: number
  onOpenNotifications?: () => void
}

export function PendingJobRequestCard({
  request,
  onAccept,
  onReject,
  accepting,
  rejecting,
  className,
  otherPendingCount = 0,
  onOpenNotifications,
}: Props) {
  const { user } = useAuth()
  if (!canAcceptJobRequests(user?.role)) return null

  const showOtherPending = otherPendingCount > 0
  const busy = Boolean(accepting || rejecting)

  return (
    <div className={cn('pending-job-request-card', className)}>
      <div className="min-w-0 flex-1">
        <div className="pending-job-request-card__head">
          <div className="pending-job-request-card__eyebrow">Job Request</div>
          {showOtherPending ? (
            <span className="pending-job-request-card__pending">
              <strong>{otherPendingCount}</strong> pending
            </span>
          ) : null}
        </div>
        <div className="pending-job-request-card__body">
          <span className="pending-job-request-card__title">
            {request.position_title?.trim() || 'Untitled role'}
          </span>{' '}
          <span className="text-[var(--text-muted)]">|</span>{' '}
          <span className="pending-job-request-card__client">
            {request.client?.trim() || '—'}
          </span>{' '}
          <span className="text-[var(--text-muted)]">|</span>{' '}
          <span className="pending-job-request-card__urgency">
            Urgency {urgencyLabel(request.urgency)}
          </span>
          {showOtherPending ? (
            <>
              {' '}
              <button
                type="button"
                className="pending-job-request-card__notify-link"
                aria-label={`Open ${otherPendingCount} pending job requests`}
                onClick={onOpenNotifications}
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
              </button>
            </>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={onReject}
        >
          {rejecting ? '…' : 'Reject'}
        </Button>
        <Button type="button" size="sm" disabled={busy} onClick={onAccept}>
          {accepting ? '…' : 'Accept'}
        </Button>
      </div>
    </div>
  )
}
