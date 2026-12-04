import { getAccessToken, getRefreshToken, setAccessToken, setRefreshToken } from '../auth/authStorage'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

export type ApiError = {
  status: number
  message: string
  details?: unknown
}

type ValidationErrorItem = {
  type?: string
  loc?: Array<string | number>
  msg?: string
  input?: unknown
  ctx?: unknown
}

function asStringMessage(data: unknown, fallback: string) {
  const d: any = data as any
  const detail = d?.detail
  const name = typeof d?.name === 'string' ? d.name.trim() : ''

  const withName = (msg: string) => {
    const trimmed = msg.trim()
    if (!trimmed) return fallback
    return name && name.toLowerCase() !== trimmed.toLowerCase()
      ? `${name} — ${trimmed}`
      : trimmed
  }

  if (typeof detail === 'string' && detail.trim()) return withName(detail)

  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as ValidationErrorItem
    if (typeof first?.msg === 'string' && first.msg.trim()) {
      return withName(first.msg)
    }
    return withName(JSON.stringify(detail))
  }

  if (detail && typeof detail === 'object') {
    const detailMessage = (detail as { message?: unknown }).message
    if (typeof detailMessage === 'string' && detailMessage.trim()) {
      return withName(detailMessage)
    }
  }

  if (typeof d?.message === 'string' && d.message.trim()) return withName(d.message)
  if (name) return name
  return fallback
}

type ParsedResponse = {
  res: Response
  data: unknown
}

let refreshAccessTokenPromise: Promise<string | null> | null = null

async function parseResponse(res: Response): Promise<ParsedResponse> {
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? (JSON.parse(text) as unknown) : null
  } catch {
    data = text
  }
  return { res, data }
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshAccessTokenPromise) return refreshAccessTokenPromise

  refreshAccessTokenPromise = (async () => {
    const refreshToken = getRefreshToken()
    if (!refreshToken) return null

    const { res, data } = await parseResponse(
      await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      }),
    )

    if (!res.ok) return null

    const d: any = data as any
    const nextAccessToken = d?.access_token
    if (typeof nextAccessToken !== 'string' || !nextAccessToken.trim()) return null

    setAccessToken(nextAccessToken)
    if (typeof d?.refresh_token === 'string' && d.refresh_token.trim()) {
      setRefreshToken(d.refresh_token)
    }
    return nextAccessToken
  })()

  try {
    return await refreshAccessTokenPromise
  } finally {
    refreshAccessTokenPromise = null
  }
}

function toApiError(res: Response, data: unknown): ApiError {
  return {
    status: res.status,
    message: asStringMessage(data, res.statusText),
    details: data,
  }
}

async function fetchWithAuthRetry(path: string, init: RequestInit, hasRetried = false): Promise<ParsedResponse> {
  const token = getAccessToken()
  const headers: Record<string, string> = {
    ...((init.headers as Record<string, string>) ?? {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const parsed = await parseResponse(
    await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    }),
  )

  const shouldRefresh =
    parsed.res.status === 401 &&
    !hasRetried &&
    path !== '/auth/refresh'

  if (!shouldRefresh) return parsed

  const newAccessToken = await refreshAccessToken()
  if (!newAccessToken) return parsed

  return fetchWithAuthRetry(path, init, true)
}

async function fetchWithAuthRetryRaw(
  path: string,
  init: RequestInit,
  hasRetried = false,
): Promise<Response> {
  const token = getAccessToken()
  const headers: Record<string, string> = {
    ...((init.headers as Record<string, string>) ?? {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  })

  const shouldRefresh =
    res.status === 401 && !hasRetried && path !== '/auth/refresh'

  if (!shouldRefresh) return res

  const newAccessToken = await refreshAccessToken()
  if (!newAccessToken) return res

  return fetchWithAuthRetryRaw(path, init, true)
}

/** GET binary response (e.g. file download / preview). */
export async function apiGetBlob(path: string, init?: RequestInit): Promise<Blob> {
  const res = await fetchWithAuthRetryRaw(path, {
    method: 'GET',
    ...init,
  })

  if (!res.ok) {
    const { data } = await parseResponse(res)
    throw toApiError(res, data)
  }

  return res.blob()
}

/** GET binary from absolute or site-relative URL (e.g. `display_url`). */
export async function apiGetBlobFromUrl(url: string): Promise<Blob> {
  const trimmed = url.trim()
  const resolved = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${API_BASE_URL.replace(/\/$/, '')}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`

  const res = await fetchWithAuthRetryRaw(resolved, { method: 'GET' })

  if (!res.ok) {
    const { data } = await parseResponse(res)
    throw toApiError(res, data)
  }

  return res.blob()
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  }

  const { res, data } = await fetchWithAuthRetry(path, {
    ...init,
    headers,
  })

  if (!res.ok) {
    throw toApiError(res, data)
  }

  return data as T
}

/** GET JSON without forcing `Content-Type: application/json` (read-only endpoints). */
export async function apiGetJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { res, data } = await fetchWithAuthRetry(path, {
    method: 'GET',
    ...init,
  })

  if (!res.ok) {
    throw toApiError(res, data)
  }

  return data as T
}

/** Multipart/form-data upload. Do not set Content-Type; browser sets it with boundary. */
export async function apiFormData<T>(
  path: string,
  formData: FormData,
  init?: { method?: 'POST' | 'PATCH' | 'PUT' },
): Promise<T> {
  const { res, data } = await fetchWithAuthRetry(path, {
    method: init?.method ?? 'POST',
    body: formData,
  })

  if (!res.ok) {
    throw toApiError(res, data)
  }

  return data as T
}

/**
 * JSON request without Authorization (public share links, etc.).
 * Never attaches a bearer token and does not attempt refresh.
 */
export async function apiPublicJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  }
  delete headers.Authorization
  delete headers.authorization

  const { res, data } = await parseResponse(
    await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    }),
  )

  if (!res.ok) {
    throw toApiError(res, data)
  }

  return data as T
}

