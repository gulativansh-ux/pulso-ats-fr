import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiJson } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { canAcceptJobRequests, type UserRole } from '../auth/types'
import {
  decodeHtmlEntities,
  extractJobRequestsArray,
  extractNotificationsArray,
  parseJobRequestCountry,
  parseLocationIdsList,
} from './parseJobRequestLocation'

/** Pending row from GET /jobs/requests (newest first). */
export type JobRequestPending = {
  request_id: number
  client?: string
  position_title?: string
  urgency?: string
  /** `no_remote` | `hybrid` | `remote` (case may vary on older rows). */
  remote_status?: string
  created_at?: string
  job_status?: string
  meeting_transcript?: string
  country?: string
  location_ids_list?: number[]
  headcount?: string
  salary_min?: string
  salary_max?: string
  job_description?: string
  observations?: string | null
  openai_costing_id?: number | null
  openai_costing_ids?: number[]
}

/** Comment notification from GET /jobs/requests (`notifications`). */
export type CommentNotification = {
  notification_id: number
  candidate_id?: number
  job_id?: number
  candidate_name?: string
  actor_name?: string
  actor_role?: string
  actor_user_id?: string
  message?: string
  comment_excerpt?: string
  is_read: boolean
  created_at?: string
}

type JobRequestsState = {
  jobRequests: JobRequestPending[]
  loading: boolean
  error: string | null
  refreshJobRequests: () => Promise<void>
  acceptJobRequest: (requestId: number) => Promise<void>
  acceptingId: number | null
  rejectJobRequest: (requestId: number) => Promise<void>
  rejectingId: number | null
  commentNotifications: CommentNotification[]
  markCommentNotificationRead: (notificationId: number) => Promise<void>
  markingCommentNotificationReadId: number | null
  clientRequests: ClientRequestItem[]
  clientRequestsLoading: boolean
  clientRequestsError: string | null
  refreshClientRequests: (status?: ClientRequestStatusFilter) => Promise<void>
  updateClientRequestStatus: (
    requestId: number,
    status: ClientRequestStatus,
    rescheduledInterviewAt?: string,
  ) => Promise<void>
  updatingClientRequestId: number | null
  markClientRequestRead: (requestId: number) => Promise<void>
  markingClientRequestReadId: number | null
}

const JobRequestsContext = createContext<JobRequestsState | null>(null)
const JOB_REQUESTS_POLL_INTERVAL_MS = 60_000

export type ClientRequestStatus =
  | 'pending'
  | 'approved'
  | 'scheduled'
  | 'rescheduled'
  | 'rejected'
export type ClientRequestStatusFilter = '' | ClientRequestStatus

export type ClientRequestItem = {
  request_id: number
  status: ClientRequestStatusFilter
  request_type?: string
  request_description?: string
  candidate_id?: number
  candidate_name?: string
  client_name?: string
  client_email?: string
  job_id?: number
  job_title?: string
  company_name?: string
  scheduled_interview_at?: string
  rescheduled_interview_at?: string
  created_at?: string
  is_read?: boolean
  raw: Record<string, unknown>
}

const CLIENT_REQUEST_STATUSES: ClientRequestStatus[] = [
  'pending',
  'approved',
  'scheduled',
  'rescheduled',
  'rejected',
]

function normalizeClientRequestStatus(v: unknown): ClientRequestStatusFilter {
  const s = typeof v === 'string' ? v.toLowerCase().trim() : ''
  if (CLIENT_REQUEST_STATUSES.includes(s as ClientRequestStatus)) {
    return s as ClientRequestStatus
  }
  return ''
}

function parseIsRead(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (raw === 1 || raw === '1' || raw === 'true') return true
  return false
}

function parseClientRequestId(raw: Record<string, unknown>): number | null {
  const id = raw.request_id ?? raw.client_request_id ?? raw.id
  if (typeof id === 'number' && Number.isFinite(id)) return id
  if (typeof id === 'string') {
    const n = parseInt(id, 10)
    if (!Number.isNaN(n)) return n
  }
  return null
}

function formatClientRequests(raw: unknown): ClientRequestItem[] {
  if (!raw) return []
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'object'
      ? (() => {
          const body = raw as Record<string, unknown>
          if (Array.isArray(body.client_requests)) return body.client_requests
          if (Array.isArray(body.requests)) return body.requests
          if (Array.isArray(body.items)) return body.items
          if (Array.isArray(body.data)) return body.data
          return []
        })()
      : []
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const obj = entry as Record<string, unknown>
      const request_id = parseClientRequestId(obj)
      if (request_id == null) return null
      return {
        request_id,
        status: normalizeClientRequestStatus(obj.status ?? obj.request_status),
        request_description:
          typeof obj.request_description === 'string'
            ? obj.request_description
            : undefined,
        request_type:
          typeof obj.request_type === 'string'
            ? obj.request_type
            : undefined,
        candidate_id:
          typeof obj.candidate_id === 'number'
            ? obj.candidate_id
            : typeof obj.candidate_id === 'string' && /^\d+$/.test(obj.candidate_id)
              ? parseInt(obj.candidate_id, 10)
              : undefined,
        candidate_name:
          typeof obj.candidate_name === 'string' ? obj.candidate_name : undefined,
        client_name: typeof obj.client_name === 'string' ? obj.client_name : undefined,
        client_email: typeof obj.client_email === 'string' ? obj.client_email : undefined,
        job_id:
          typeof obj.job_id === 'number'
            ? obj.job_id
            : typeof obj.job_id === 'string' && /^\d+$/.test(obj.job_id)
              ? parseInt(obj.job_id, 10)
              : undefined,
        job_title: typeof obj.job_title === 'string' ? obj.job_title : undefined,
        company_name:
          typeof obj.company_name === 'string' ? obj.company_name : undefined,
        scheduled_interview_at:
          typeof obj.scheduled_interview_at === 'string'
            ? obj.scheduled_interview_at
            : undefined,
        rescheduled_interview_at:
          typeof obj.rescheduled_interview_at === 'string'
            ? obj.rescheduled_interview_at
            : undefined,
        created_at: typeof obj.created_at === 'string' ? obj.created_at : undefined,
        is_read: parseIsRead(obj.is_read),
        raw: obj,
      } as ClientRequestItem
    })
    .filter((x): x is ClientRequestItem => x != null)
}

function parseOpenaiCostingId(raw: unknown): number | null | undefined {
  if (raw == null) return raw === null ? null : undefined
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return parseInt(raw, 10)
  return undefined
}

function parseOpenaiCostingIds(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const ids = raw
    .map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? parseInt(v, 10) : NaN))
    .filter((n) => Number.isFinite(n))
  return ids.length > 0 ? ids : undefined
}

function formatList(raw: unknown): JobRequestPending[] {
  const jr = extractJobRequestsArray(raw)
  if (!jr.length) return []
  return jr
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const o = row as Record<string, unknown>
      const id = o.request_id
      if (typeof id !== 'number' && typeof id !== 'string') return null
      const request_id = typeof id === 'number' ? id : parseInt(String(id), 10)
      if (Number.isNaN(request_id)) return null
      return {
        request_id,
        client: typeof o.client === 'string' ? o.client : undefined,
        position_title: typeof o.position_title === 'string' ? o.position_title : undefined,
        urgency: typeof o.urgency === 'string' ? o.urgency : undefined,
        remote_status:
          typeof o.remote_status === 'string' && o.remote_status.trim()
            ? o.remote_status.trim()
            : undefined,
        created_at: typeof o.created_at === 'string' ? o.created_at : undefined,
        job_status: typeof o.job_status === 'string' ? o.job_status : undefined,
        meeting_transcript: typeof o.meeting_transcript === 'string' ? o.meeting_transcript : undefined,
        country: parseJobRequestCountry(o.country),
        location_ids_list: parseLocationIdsList(o.location_ids_list),
        headcount: o.headcount != null ? String(o.headcount) : undefined,
        salary_min: o.salary_min != null ? String(o.salary_min) : undefined,
        salary_max: o.salary_max != null ? String(o.salary_max) : undefined,
        job_description: typeof o.job_description === 'string' ? o.job_description : undefined,
        observations:
          typeof o.observations === 'string'
            ? o.observations
            : o.observations === null
              ? null
              : undefined,
        openai_costing_id: parseOpenaiCostingId(o.openai_costing_id),
        openai_costing_ids: parseOpenaiCostingIds(o.openai_costing_ids),
      } as JobRequestPending
    })
    .filter((x): x is JobRequestPending => x != null)
}

function parseOptionalId(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return parseInt(raw, 10)
  return undefined
}

function parseNotificationId(raw: Record<string, unknown>): number | null {
  const id = raw.notification_id ?? raw.id
  if (typeof id === 'number' && Number.isFinite(id)) return id
  if (typeof id === 'string') {
    const n = parseInt(id, 10)
    if (!Number.isNaN(n)) return n
  }
  return null
}

function parseOptionalStringId(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  return undefined
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  return raw as Record<string, unknown>
}

function parseActorUserId(obj: Record<string, unknown>): string | undefined {
  const nestedActor = asRecord(obj.actor)
  const actorSpecific = [
    obj.actor_user_uuid,
    obj.actor_uuid,
    obj.actor_user_id,
    obj.actor_id,
    nestedActor?.user_uuid,
    nestedActor?.uuid,
    nestedActor?.id,
    nestedActor?.user_id,
    obj.created_by_auth_user_id,
    obj.created_by_id,
    obj.created_by,
  ]
  for (const value of actorSpecific) {
    const id = parseOptionalStringId(value)
    if (id) return id
  }
  // Comment payloads use user_uuid for the author; skip generic user_id so we
  // do not treat the notification recipient as the commenter.
  if (
    obj.actor_name != null ||
    obj.actor_role != null ||
    obj.comment_excerpt != null
  ) {
    return parseOptionalStringId(obj.user_uuid)
  }
  return undefined
}

function normalizeMatchValue(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Hide comment notifications that the signed-in admin/recruiter created themselves. */
export function isOwnStaffCommentNotification(
  n: Pick<CommentNotification, 'actor_user_id' | 'actor_name' | 'actor_role'>,
  user: { id: string; name?: string; role?: string } | null | undefined,
): boolean {
  if (!user?.id) return false
  if (user.role !== 'admin' && user.role !== 'recruiter') return false

  if (n.actor_user_id) {
    return normalizeMatchValue(n.actor_user_id) === normalizeMatchValue(user.id)
  }

  const actorRole = n.actor_role?.toLowerCase().trim()
  if (actorRole && actorRole !== 'admin' && actorRole !== 'recruiter') {
    return false
  }

  const actorName = n.actor_name?.trim()
  const userName = user.name?.trim()
  return Boolean(
    actorName &&
      userName &&
      normalizeMatchValue(actorName) === normalizeMatchValue(userName),
  )
}

function formatCommentNotifications(raw: unknown): CommentNotification[] {
  return extractNotificationsArray(raw)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const obj = entry as Record<string, unknown>
      const notification_id = parseNotificationId(obj)
      if (notification_id == null) return null
      return {
        notification_id,
        candidate_id: parseOptionalId(obj.candidate_id),
        job_id: parseOptionalId(obj.job_id),
        candidate_name:
          typeof obj.candidate_name === 'string' ? obj.candidate_name : undefined,
        actor_name: typeof obj.actor_name === 'string' ? obj.actor_name : undefined,
        actor_role: typeof obj.actor_role === 'string' ? obj.actor_role : undefined,
        actor_user_id: parseActorUserId(obj),
        message: typeof obj.message === 'string' ? obj.message : undefined,
        comment_excerpt:
          typeof obj.comment_excerpt === 'string'
            ? decodeHtmlEntities(obj.comment_excerpt) || undefined
            : undefined,
        is_read: parseIsRead(obj.is_read),
        created_at: typeof obj.created_at === 'string' ? obj.created_at : undefined,
      } as CommentNotification
    })
    .filter((x): x is CommentNotification => x != null)
    .sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return tb - ta
    })
}

export function JobRequestsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const role = (user?.role ?? '') as UserRole | ''
  const isAdmin = role === 'admin'
  const canManageJobRequests = canAcceptJobRequests(role)
  const [jobRequests, setJobRequests] = useState<JobRequestPending[]>([])
  const [commentNotifications, setCommentNotifications] = useState<CommentNotification[]>(
    [],
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [acceptingId, setAcceptingId] = useState<number | null>(null)
  const [rejectingId, setRejectingId] = useState<number | null>(null)
  const [markingCommentNotificationReadId, setMarkingCommentNotificationReadId] =
    useState<number | null>(null)
  const [clientRequests, setClientRequests] = useState<ClientRequestItem[]>([])
  const [clientRequestsLoading, setClientRequestsLoading] = useState(false)
  const [clientRequestsError, setClientRequestsError] = useState<string | null>(null)
  const [updatingClientRequestId, setUpdatingClientRequestId] = useState<number | null>(
    null,
  )
  const [markingClientRequestReadId, setMarkingClientRequestReadId] = useState<
    number | null
  >(null)

  const refreshJobRequests = useCallback(async () => {
    if (!user?.id || !canManageJobRequests) {
      setJobRequests([])
      setCommentNotifications([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await apiJson<unknown>('/jobs/requests')
      setJobRequests(formatList(res))
      setCommentNotifications(
        formatCommentNotifications(res).filter(
          (n) => !isOwnStaffCommentNotification(n, user),
        ),
      )
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load job requests'
      setError(msg)
      setJobRequests([])
      setCommentNotifications([])
    } finally {
      setLoading(false)
    }
  }, [user?.id, user?.name, user?.role, canManageJobRequests])

  useEffect(() => {
    void refreshJobRequests()
  }, [refreshJobRequests])

  useEffect(() => {
    if (!user?.id || !canManageJobRequests) return
    const timer = window.setInterval(() => {
      void refreshJobRequests()
    }, JOB_REQUESTS_POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [canManageJobRequests, refreshJobRequests, user?.id])

  const refreshClientRequests = useCallback(
    async (status: ClientRequestStatusFilter = '') => {
      if (!user?.id || !isAdmin) {
        setClientRequests([])
        return
      }
      setClientRequestsLoading(true)
      setClientRequestsError(null)
      try {
        const statusesToFetch: ClientRequestStatus[] = status
          ? [status]
          : CLIENT_REQUEST_STATUSES

        const results = await Promise.all(
          statusesToFetch.map(async (statusValue) => {
            const qs = new URLSearchParams({
              user_uuid: user.id,
              status: statusValue,
            })
            const res = await apiJson<unknown>(`/client-requests?${qs.toString()}`)
            return formatClientRequests(res)
          }),
        )

        const byId = new Map<number, ClientRequestItem>()
        for (const list of results) {
          for (const item of list) {
            byId.set(item.request_id, item)
          }
        }
        setClientRequests([...byId.values()])
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to load client requests'
        setClientRequestsError(msg)
        setClientRequests([])
      } finally {
        setClientRequestsLoading(false)
      }
    },
    [isAdmin, user?.id],
  )

  useEffect(() => {
    void refreshClientRequests('pending')
  }, [refreshClientRequests])

  useEffect(() => {
    if (!user?.id || !isAdmin) return
    const timer = window.setInterval(() => {
      void refreshClientRequests('pending')
    }, JOB_REQUESTS_POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isAdmin, refreshClientRequests, user?.id])

  const updateClientRequestStatus = useCallback(
    async (
      requestId: number,
      status: ClientRequestStatus,
      rescheduledInterviewAt?: string,
    ) => {
      setUpdatingClientRequestId(requestId)
      setClientRequestsError(null)
      try {
        const body: Record<string, string> = { status, request_status: status }
        if (status === 'rescheduled' && rescheduledInterviewAt) {
          body.rescheduled_interview_at = rescheduledInterviewAt
        }
        await apiJson(`/client-requests/${requestId}/status`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
        setClientRequests((prev) =>
          prev.map((item) =>
            item.request_id === requestId
              ? {
                  ...item,
                  status,
                  ...(status === 'rescheduled' && rescheduledInterviewAt
                    ? { rescheduled_interview_at: rescheduledInterviewAt }
                    : {}),
                }
              : item,
          ),
        )
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to update client request status'
        setClientRequestsError(msg)
      } finally {
        setUpdatingClientRequestId(null)
      }
    },
    [],
  )

  const markCommentNotificationRead = useCallback(
    async (notificationId: number) => {
      setMarkingCommentNotificationReadId(notificationId)
      setCommentNotifications((prev) =>
        prev.map((item) =>
          item.notification_id === notificationId ? { ...item, is_read: true } : item,
        ),
      )
      try {
        await apiJson<{ notification_id: number; is_read: boolean }>(
          `/notifications/${notificationId}/read`,
          {
            method: 'PATCH',
            body: JSON.stringify({ is_read: true }),
          },
        )
      } catch (err: unknown) {
        setCommentNotifications((prev) =>
          prev.map((item) =>
            item.notification_id === notificationId ? { ...item, is_read: false } : item,
          ),
        )
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to mark notification as read'
        setError(msg)
        throw err
      } finally {
        setMarkingCommentNotificationReadId(null)
      }
    },
    [],
  )

  const markClientRequestRead = useCallback(
    async (requestId: number) => {
      if (!user?.id) return
      setMarkingClientRequestReadId(requestId)
      setClientRequests((prev) =>
        prev.map((item) =>
          item.request_id === requestId ? { ...item, is_read: true } : item,
        ),
      )
      try {
        await apiJson<{ request_id: number; is_read: boolean }>(
          '/client-requests/read',
          {
            method: 'PATCH',
            body: JSON.stringify({ user_id: user.id, request_id: requestId }),
          },
        )
      } catch (err: unknown) {
        setClientRequests((prev) =>
          prev.map((item) =>
            item.request_id === requestId ? { ...item, is_read: false } : item,
          ),
        )
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to mark notification as read'
        setClientRequestsError(msg)
        throw err
      } finally {
        setMarkingClientRequestReadId(null)
      }
    },
    [user?.id],
  )

  const acceptJobRequest = useCallback(
    async (requestId: number) => {
      setAcceptingId(requestId)
      try {
        await apiJson(`/jobs/requests/${requestId}/accept`, { method: 'POST' })
        await refreshJobRequests()
      } finally {
        setAcceptingId(null)
      }
    },
    [refreshJobRequests],
  )

  const rejectJobRequest = useCallback(
    async (requestId: number) => {
      setRejectingId(requestId)
      try {
        await apiJson('/jobs/requests/status', {
          method: 'PATCH',
          body: JSON.stringify({
            request_id: requestId,
            job_status: 'rejected',
          }),
        })
        await refreshJobRequests()
      } finally {
        setRejectingId(null)
      }
    },
    [refreshJobRequests],
  )

  const value = useMemo<JobRequestsState>(
    () => ({
      jobRequests,
      loading,
      error,
      refreshJobRequests,
      acceptJobRequest,
      acceptingId,
      rejectJobRequest,
      rejectingId,
      commentNotifications,
      markCommentNotificationRead,
      markingCommentNotificationReadId,
      clientRequests,
      clientRequestsLoading,
      clientRequestsError,
      refreshClientRequests,
      updateClientRequestStatus,
      updatingClientRequestId,
      markClientRequestRead,
      markingClientRequestReadId,
    }),
    [
      jobRequests,
      loading,
      error,
      refreshJobRequests,
      acceptJobRequest,
      acceptingId,
      rejectJobRequest,
      rejectingId,
      commentNotifications,
      markCommentNotificationRead,
      markingCommentNotificationReadId,
      clientRequests,
      clientRequestsLoading,
      clientRequestsError,
      refreshClientRequests,
      updateClientRequestStatus,
      updatingClientRequestId,
      markClientRequestRead,
      markingClientRequestReadId,
    ],
  )

  return <JobRequestsContext.Provider value={value}>{children}</JobRequestsContext.Provider>
}

export function useJobRequests() {
  const ctx = useContext(JobRequestsContext)
  if (!ctx) throw new Error('useJobRequests must be used within JobRequestsProvider')
  return ctx
}

export function urgencyLabel(u: string | undefined): string {
  if (!u) return '—'
  const x = u.toLowerCase()
  if (x === 'low' || x === 'medium' || x === 'high') {
    return x.charAt(0).toUpperCase() + x.slice(1)
  }
  return u
}
