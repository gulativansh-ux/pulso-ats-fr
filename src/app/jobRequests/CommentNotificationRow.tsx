import { MessageCircle } from 'lucide-react'
import type { CommentNotification } from './JobRequestsContext'
import { commentNotificationBellParts, formatNotificationTime } from './notificationCopy'
import { cn } from '../ui/cn'

type Props = {
  notification: CommentNotification
  onActivate: () => void
}

export function CommentNotificationRow({ notification, onActivate }: Props) {
  const isRead = notification.is_read === true
  const { line1, line2 } = commentNotificationBellParts(notification)
  const timeLabel = formatNotificationTime(notification.created_at)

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
              {line2 ? (
                <div
                  className={cn(
                    'notification-row__line2',
                    isRead ? 'notification-row__line2--read' : 'notification-row__line2--unread',
                  )}
                >
                  {line2}
                </div>
              ) : null}
              {timeLabel ? (
                <div className="notification-row__time">{timeLabel}</div>
              ) : null}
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
              {notification.candidate_id != null ? (
                <span className="notification-row__link">
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  View comment
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}
