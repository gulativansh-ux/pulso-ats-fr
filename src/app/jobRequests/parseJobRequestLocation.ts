/** Parse `location_ids_list` from GET /jobs/requests rows (array, or JSON string). */
export function parseLocationIdsList(raw: unknown): number[] | undefined {
  if (raw == null) return undefined

  let arr: unknown[] | undefined
  if (Array.isArray(raw)) {
    arr = raw
  } else if (typeof raw === 'string') {
    const t = raw.trim()
    if (!t) return undefined
    try {
      const parsed: unknown = JSON.parse(t)
      if (Array.isArray(parsed)) arr = parsed
    } catch {
      return undefined
    }
  }

  if (!arr?.length) return undefined

  const ids = arr
    .map((id) => (typeof id === 'number' ? id : parseInt(String(id), 10)))
    .filter((id) => Number.isFinite(id))

  if (!ids.length) return undefined
  return [...ids].sort((a, b) => a - b)
}

export function parseJobRequestCountry(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const t = raw.trim()
  return t || undefined
}

/** First country name when `country` is comma-separated (salary / single-select fields). */
export function firstCountryFromJobRequestField(country: string | undefined): string | undefined {
  if (!country?.trim()) return undefined
  const first = country
    .split(',')
    .map((s) => s.trim())
    .find(Boolean)
  return first || undefined
}

export function extractJobRequestsArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  if (!raw || typeof raw !== 'object') return []
  const o = raw as Record<string, unknown>
  if (Array.isArray(o.job_requests)) return o.job_requests
  if (Array.isArray(o.requests)) return o.requests
  if (Array.isArray(o.items)) return o.items
  if (Array.isArray(o.data)) return o.data
  return []
}

/** Comment notifications from GET /jobs/requests (`notifications` array). */
export function extractNotificationsArray(raw: unknown): unknown[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
  const o = raw as Record<string, unknown>
  return Array.isArray(o.notifications) ? o.notifications : []
}

/** Decode `&nbsp;` / other HTML entities from comment excerpts. */
export function decodeHtmlEntities(value: string): string {
  const raw = value.replace(/&nbsp;/gi, ' ')
  if (typeof document !== 'undefined') {
    const el = document.createElement('textarea')
    el.innerHTML = raw
    return (el.value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  }
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}
