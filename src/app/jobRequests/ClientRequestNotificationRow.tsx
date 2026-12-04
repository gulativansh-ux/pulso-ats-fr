import { Link2 } from 'lucide-react'
import type { ClientRequestItem } from './JobRequestsContext'
import { clientRequestBellParts } from './notificationCopy'
import { cn } from '../ui/cn'

type Props = {
  request: ClientRequestItem
  onActivate: () => void
  onViewCandidate?: (event: React.MouseEvent) => void
}

export function ClientRequestNotificationRow({
  request,
  onActivate,
  onViewCandidate,
}: Props) {
  const isRead = request.is_read === true
  const { line1, line2 } = clientRequestBellParts(request)
  const viewLabel =
    request.request_type === 'send_offer' || request.request_type === 'offer'
      ? 'View offer'
      : 'View message'

  return (
    <li
      className={cn(
        'notification-row',
        isRead ? 'notification-row--read' : 'notification-row--unread',
      )}
      onClick={onActivate}
    >
      <div className="flex items-start gap-2">
        <span
          className={cn(
            'notification-row__dot',
            isRead ? 'notification-row__dot--read' : 'notification-row__dot--unread',
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  'notification-row__line1',
                  isRead ? 'notification-row__line1--read' : 'notification-row__line1--unread',
                )}
              >
                {line1}
              </div>
              <div
                className={cn(
                  'notification-row__line2',
                  isRead ? 'notification-row__line2--read' : 'notification-row__line2--unread',
                )}
              >
                {line2}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <span
                className={cn(
                  'notification-row__badge',
                  isRead ? 'notification-row__badge--read' : 'notification-row__badge--unread',
                )}
              >
                {isRead ? 'Read' : 'Unread'}
              </span>
              {request.candidate_id != null && onViewCandidate ? (
                <button
                  type="button"
                  className="notification-row__link"
                  onClick={onViewCandidate}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {viewLabel}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}
