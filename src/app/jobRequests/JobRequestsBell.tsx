import { Bell } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { canAcceptJobRequests } from '../auth/types'
import { buildCandidateDetailsPath } from '../shared/candidateDetailApi'
import { Button } from '../ui/Button'
import { cn } from '../ui/cn'
import { ClientRequestNotificationRow } from './ClientRequestNotificationRow'
import { CommentNotificationRow } from './CommentNotificationRow'
import {
  urgencyLabel,
  useJobRequests,
  type ClientRequestItem,
  type CommentNotification,
} from './JobRequestsContext'
import { OPEN_NOTIFICATIONS_BELL_EVENT } from './openNotificationsBell'
import { useAcceptJobRequestAndNavigate } from './useAcceptJobRequestAndNavigate'

/** Pending requests after the newest (index 0), shown in the header bell. */
export function JobRequestsBell() {
  const { user } = useAuth()
  const {
    jobRequests,
    acceptingId,
    rejectingId,
    rejectJobRequest,
    refreshJobRequests,
    commentNotifications,
    markCommentNotificationRead,
    markingCommentNotificationReadId,
    clientRequests,
    clientRequestsLoading,
    clientRequestsError,
    refreshClientRequests,
    markClientRequestRead,
    markingClientRequestReadId,
  } = useJobRequests()
  const navigate = useNavigate()
  const acceptJobRequestAndDescribe = useAcceptJobRequestAndNavigate()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const isAdmin = user?.role === 'admin'
  const canManageJobRequests = canAcceptJobRequests(user?.role)

  const older = canManageJobRequests ? jobRequests.slice(1) : []
  const jobRequestCount = older.length

  const pendingClientRequests = useMemo(
    () => (isAdmin ? clientRequests.filter((r) => r.status === 'pending') : []),
    [isAdmin, clientRequests],
  )
  const unreadClientRequests = useMemo(
    () => pendingClientRequests.filter((r) => !r.is_read),
    [pendingClientRequests],
  )
  const readClientRequests = useMemo(
    () => pendingClientRequests.filter((r) => r.is_read),
    [pendingClientRequests],
  )

  const unreadCommentNotifications = useMemo(
    () => commentNotifications.filter((n) => !n.is_read),
    [commentNotifications],
  )
  const readCommentNotifications = useMemo(
    () => commentNotifications.filter((n) => n.is_read),
    [commentNotifications],
  )
  const unreadCommentCount = unreadCommentNotifications.length

  const unreadClientCount = unreadClientRequests.length
  const badgeCount = jobRequestCount + unreadClientCount + unreadCommentCount
  const showBell =
    badgeCount > 0 ||
    (isAdmin && pendingClientRequests.length > 0) ||
    (canManageJobRequests && commentNotifications.length > 0)

  const openClientRequest = useCallback(
    async (r: ClientRequestItem, options?: { candidateTab?: boolean }) => {
      if (!r.is_read) {
        try {
          await markClientRequestRead(r.request_id)
        } catch {
          return
        }
      }

      if (options?.candidateTab && r.candidate_id != null) {
        const requestType =
          r.request_type === 'offer' ? 'offer' : r.request_type
        const scheduled = r.scheduled_interview_at
          ? `&scheduledInterviewAt=${encodeURIComponent(r.scheduled_interview_at)}`
          : ''
        navigate(
          `/candidates/${r.candidate_id}?tab=messages&requestType=${requestType}${scheduled}`,
        )
      } else {
        navigate('/admin/client-requests', {
          state: { highlightRequestId: r.request_id },
        })
      }
      setOpen(false)
    },
    [markClientRequestRead, navigate],
  )

  const openCommentNotification = useCallback(
    async (n: CommentNotification) => {
      if (!n.is_read) {
        try {
          await markCommentNotificationRead(n.notification_id)
        } catch {
          return
        }
      }

      if (n.candidate_id != null) {
        navigate(
          buildCandidateDetailsPath(n.candidate_id, {
            jobId: n.job_id != null ? String(n.job_id) : undefined,
            tab: 'comments',
          }),
        )
      }
      setOpen(false)
    },
    [markCommentNotificationRead, navigate],
  )

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  useEffect(() => {
    if (!open || !isAdmin) return
    void refreshClientRequests('pending')
  }, [open, isAdmin, refreshClientRequests])

  useEffect(() => {
    if (!open || !canManageJobRequests) return
    void refreshJobRequests()
  }, [open, canManageJobRequests, refreshJobRequests])

  useEffect(() => {
    function onOpenBell() {
      setOpen(true)
    }
    window.addEventListener(OPEN_NOTIFICATIONS_BELL_EVENT, onOpenBell)
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_BELL_EVENT, onOpenBell)
  }, [])

  if (!showBell) return null

  return (
    <div className="notifications-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className={cn('notifications-bell-btn', open && 'notifications-bell-btn--open')}
        aria-label={
          badgeCount > 0
            ? `${badgeCount} unread notifications`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <Bell className="notifications-bell-btn__icon" aria-hidden />
        {badgeCount > 0 ? (
          <span className="notifications-bell-btn__badge" aria-hidden>
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="notifications-dropdown" role="dialog" aria-label="Notifications">
          {canManageJobRequests && commentNotifications.length > 0 ? (
            <>
              <div className="notifications-dropdown__section-title">
                <div>Comments</div>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                  <span className="notifications-dropdown__pill notifications-dropdown__pill--sky">
                    Unread {unreadCommentCount}
                  </span>
                  <span className="notifications-dropdown__pill notifications-dropdown__pill--muted">
                    Read {readCommentNotifications.length}
                  </span>
                </div>
              </div>
              <div className="max-h-[min(50vh,20rem)] overflow-auto">
                {unreadCommentNotifications.length > 0 ? (
                  <div>
                    <div className="notifications-dropdown__sticky-head notifications-dropdown__sticky-head--unread">
                      Unread
                    </div>
                    <ul>
                      {unreadCommentNotifications.map((n) => (
                        <CommentNotificationRow
                          key={`comment-unread-${n.notification_id}`}
                          notification={n}
                          onActivate={() => void openCommentNotification(n)}
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}
                {readCommentNotifications.length > 0 ? (
                  <div>
                    <div className="notifications-dropdown__sticky-head notifications-dropdown__sticky-head--read">
                      Read
                    </div>
                    <ul>
                      {readCommentNotifications.map((n) => (
                        <CommentNotificationRow
                          key={`comment-read-${n.notification_id}`}
                          notification={n}
                          onActivate={() => void openCommentNotification(n)}
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {jobRequestCount > 0 ? (
            <>
              <div className="notifications-dropdown__section-title">
                Other pending job requests ({jobRequestCount})
              </div>
              <ul className="max-h-56 overflow-auto py-1">
                {older.map((r) => (
                  <li
                    key={r.request_id}
                    className="border-b border-[var(--border)] px-3 py-2 last:border-0 hover:bg-[var(--bg-3)]"
                  >
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {r.position_title?.trim() || 'Untitled role'}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--accent-primary)]">{r.client?.trim() || '—'}</div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-amber-200">
                        Urgency {urgencyLabel(r.urgency)}
                      </span>
                      {canManageJobRequests ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="danger"
                            className="h-7 text-xs"
                            disabled={
                              acceptingId === r.request_id ||
                              rejectingId === r.request_id
                            }
                            onClick={async () => {
                              try {
                                await rejectJobRequest(r.request_id)
                              } catch {
                                /* dropdown stays open for retry */
                              }
                            }}
                          >
                            {rejectingId === r.request_id ? '…' : 'Reject'}
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-xs"
                            disabled={
                              acceptingId === r.request_id ||
                              rejectingId === r.request_id
                            }
                            onClick={async () => {
                              try {
                                await acceptJobRequestAndDescribe(r)
                                setOpen(false)
                              } catch {
                                /* dropdown stays open for retry */
                              }
                            }}
                          >
                            {acceptingId === r.request_id ? '…' : 'Accept'}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {isAdmin ? (
            <>
              <div className="notifications-dropdown__section-title">
                <div>Client requests</div>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                  <span className="notifications-dropdown__pill notifications-dropdown__pill--sky">
                    Unread {unreadClientCount}
                  </span>
                  <span className="notifications-dropdown__pill notifications-dropdown__pill--muted">
                    Read {readClientRequests.length}
                  </span>
                </div>
              </div>

              {clientRequestsError ? (
                <div className="px-3 py-2 text-xs text-rose-300">{clientRequestsError}</div>
              ) : null}

              {clientRequestsLoading ? (
                <div className="px-3 py-3 text-xs text-[var(--text-muted)]">Loading client requests…</div>
              ) : pendingClientRequests.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[var(--text-muted)]">No client requests found.</div>
              ) : (
                <div className="max-h-[min(50vh,20rem)] overflow-auto">
                  {unreadClientRequests.length > 0 ? (
                    <div>
                      <div className="notifications-dropdown__sticky-head notifications-dropdown__sticky-head--unread">
                        Unread
                      </div>
                      <ul>
                        {unreadClientRequests.map((r) => (
                          <ClientRequestNotificationRow
                            key={`client-unread-${r.request_id}`}
                            request={r}
                            onActivate={() => void openClientRequest(r)}
                            onViewCandidate={
                              r.candidate_id != null
                                ? (event) => {
                                    event.stopPropagation()
                                    void openClientRequest(r, { candidateTab: true })
                                  }
                                : undefined
                            }
                          />
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {readClientRequests.length > 0 ? (
                    <div>
                      <div className="notifications-dropdown__sticky-head notifications-dropdown__sticky-head--read">
                        Read
                      </div>
                      <ul>
                        {readClientRequests.map((r) => (
                          <ClientRequestNotificationRow
                            key={`client-read-${r.request_id}`}
                            request={r}
                            onActivate={() => void openClientRequest(r)}
                            onViewCandidate={
                              r.candidate_id != null
                                ? (event) => {
                                    event.stopPropagation()
                                    void openClientRequest(r, { candidateTab: true })
                                  }
                                : undefined
                            }
                          />
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}

              {markingClientRequestReadId != null ? (
                <div className="border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                  Marking as read…
                </div>
              ) : null}
            </>
          ) : null}

          {markingCommentNotificationReadId != null &&
          markingClientRequestReadId == null ? (
            <div className="border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
              Marking as read…
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
