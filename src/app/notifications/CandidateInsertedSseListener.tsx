import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL, refreshAccessToken } from '../api/client'
import { getAccessToken } from '../auth/authStorage'
import { useAuth } from '../auth/AuthContext'
import { FAVICON_URL } from '../config/brandConfig'
import { buildCandidateDetailsPath } from '../shared/candidateDetailApi'
import { useToast } from '../ui/Toast'
import {
  candidateInsertedNotificationCopy,
  parseCandidateInsertedEvent,
  type CandidateInsertedEvent,
} from './candidateInserted'

const RECONNECT_MIN_MS = 1_000
const RECONNECT_MAX_MS = 30_000

function canSubscribe(role: string | undefined): boolean {
  return role === 'admin' || role === 'recruiter'
}

function candidatePath(event: CandidateInsertedEvent): string | null {
  if (event.candidate_id == null) return null
  return buildCandidateDetailsPath(event.candidate_id, {
    jobId: event.job_id != null ? String(event.job_id) : undefined,
  })
}

async function ensureNotificationPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  try {
    const result = await Notification.requestPermission()
    return result === 'granted'
  } catch {
    return false
  }
}

type SseFrame = { event: string; data: string }

/** Parse one SSE message block (fields separated by newlines, ended by blank line). */
function parseSseFrame(block: string): SseFrame | null {
  let event = 'message'
  const dataLines: string[] = []

  for (const rawLine of block.split(/\r?\n/)) {
    const line = rawLine.replace(/\r$/, '')
    if (!line || line.startsWith(':')) continue
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') event = value
    else if (field === 'data') dataLines.push(value)
  }

  if (dataLines.length === 0) return null
  return { event, data: dataLines.join('\n') }
}

/**
 * Recruiter/admin SSE for processed candidates. Shows a desktop notification
 * (and an in-app toast fallback) when `candidate_inserted` arrives.
 */
export function CandidateInsertedSseListener() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { push } = useToast()
  const navigateRef = useRef(navigate)
  const pushRef = useRef(push)

  navigateRef.current = navigate
  pushRef.current = push

  useEffect(() => {
    if (!user?.id || !canSubscribe(user.role) || !API_BASE_URL) return

    let cancelled = false
    let abortController: AbortController | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let backoffMs = RECONNECT_MIN_MS

    const clearReconnect = () => {
      if (!reconnectTimer) return
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }

    const scheduleReconnect = () => {
      if (cancelled) return
      clearReconnect()
      reconnectTimer = setTimeout(() => {
        void (async () => {
          await refreshAccessToken()
          connect()
        })()
      }, backoffMs)
      backoffMs = Math.min(backoffMs * 2, RECONNECT_MAX_MS)
    }

    const notify = (event: CandidateInsertedEvent) => {
      const { title, body } = candidateInsertedNotificationCopy(event)
      const path = candidatePath(event)

      const openCandidate = () => {
        window.focus()
        if (path) navigateRef.current(path)
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const desktop = new Notification(title, {
            body,
            icon: FAVICON_URL,
            tag: event.candidate_id != null ? `candidate-inserted-${event.candidate_id}` : undefined,
          })
          desktop.onclick = () => {
            openCandidate()
            desktop.close()
          }
        } catch {
          // Some browsers throw if permission changed between check and show.
        }
      }

      pushRef.current({
        title,
        description: body,
        duration: 12_000,
        action: path
          ? {
              label: event.duplicate ? 'View existing' : 'View',
              onClick: openCandidate,
            }
          : undefined,
      })
    }

    const handleFrame = (frame: SseFrame) => {
      if (frame.event !== 'candidate_inserted') return
      try {
        const parsed = parseCandidateInsertedEvent(JSON.parse(frame.data))
        if (parsed) notify(parsed)
      } catch {
        // Ignore malformed payloads.
      }
    }

    const readSseStream = async (body: ReadableStream<Uint8Array>) => {
      const reader = body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (!cancelled) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        // Normalize CRLF; frames end with a blank line.
        buffer = buffer.replace(/\r\n/g, '\n')

        let sep: number
        while ((sep = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 2)
          const frame = parseSseFrame(block)
          if (frame) handleFrame(frame)
        }
      }
    }

    const connect = () => {
      if (cancelled) return
      const token = getAccessToken()
      if (!token) return

      abortController?.abort()
      abortController = new AbortController()
      const signal = abortController.signal
      const url = `${API_BASE_URL.replace(/\/$/, '')}/notifications/sse`

      void (async () => {
        try {
          const res = await fetch(url, {
            method: 'GET',
            headers: {
              Accept: 'text/event-stream',
              Authorization: `Bearer ${token}`,
            },
            signal,
          })

          if (!res.ok || !res.body) {
            throw new Error(`SSE connect failed: ${res.status}`)
          }

          backoffMs = RECONNECT_MIN_MS
          await readSseStream(res.body)

          // Stream closed normally — reconnect unless we intentionally aborted.
          if (!cancelled && !signal.aborted) scheduleReconnect()
        } catch {
          if (cancelled || signal.aborted) return
          scheduleReconnect()
        }
      })()
    }

    void ensureNotificationPermission()
    connect()

    return () => {
      cancelled = true
      clearReconnect()
      abortController?.abort()
      abortController = null
    }
  }, [user?.id, user?.role])

  return null
}
