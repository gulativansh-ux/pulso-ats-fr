import { useEffect, useRef } from 'react'
import { useAuth } from '../auth/AuthContext'
import { canAcceptJobRequests } from '../auth/types'
import { useToast } from '../ui/Toast'
import { useJobRequests } from './JobRequestsContext'
import { openNotificationsBell } from './openNotificationsBell'
import { pendingNotificationsToastCopy } from './notificationCopy'

const AGGREGATE_TOAST_ID = 'notifications-summary'

/**
 * Single summary toast for all pending bell notifications (details stay in the header bell).
 */
export function NotificationToasts() {
  const { user } = useAuth()
  const { push, dismiss } = useToast()
  const { jobRequests, clientRequests, commentNotifications } = useJobRequests()
  const aggregateToastIdRef = useRef<string | null>(null)

  const isAdmin = user?.role === 'admin'
  const canManageJobRequests = canAcceptJobRequests(user?.role)

  useEffect(() => {
    const jobCount = canManageJobRequests ? jobRequests.slice(1).length : 0
    const clientCount = isAdmin
      ? clientRequests.filter((r) => r.status === 'pending' && !r.is_read).length
      : 0
    const commentCount = canManageJobRequests
      ? commentNotifications.filter((n) => !n.is_read).length
      : 0
    const total = jobCount + clientCount + commentCount

    if (total === 0) {
      if (aggregateToastIdRef.current) {
        dismiss(aggregateToastIdRef.current)
        aggregateToastIdRef.current = null
      }
      return
    }

    const { title, description } = pendingNotificationsToastCopy({
      jobCount,
      clientCount,
      commentCount,
    })
    const toastId = push({
      id: AGGREGATE_TOAST_ID,
      title,
      description,
      action: {
        label: 'Open all',
        onClick: openNotificationsBell,
      },
      duration: 0,
    })
    aggregateToastIdRef.current = toastId
  }, [jobRequests, clientRequests, commentNotifications, isAdmin, canManageJobRequests, push, dismiss])

  return null
}
