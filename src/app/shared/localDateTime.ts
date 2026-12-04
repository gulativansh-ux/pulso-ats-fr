/**
 * Parse API datetimes for display in the user's local timezone.
 *
 * Naive values (no `Z` / offset) are treated as UTC — common when backends
 * store UTC but omit the zone in JSON. Without this, `new Date("2026-10-14 11:38:57")`
 * is parsed as local in some browsers, so the clock "jumps" after refresh when
 * the API later returns an ISO string with `Z`.
 */
export function parseApiDateTime(value: string | Date | null | undefined): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (value == null) return null
  const raw = String(value).trim()
  if (!raw) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00.000Z`)
    return Number.isNaN(d.getTime()) ? null : d
  }

  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const isoish = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const d = new Date(`${isoish}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Always formats in the browser's local timezone. */
export function formatLocalDateTime(
  value: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = parseApiDateTime(value)
  if (!d) {
    if (value == null) return ''
    const fallback = String(value).trim()
    return fallback
  }
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    ...options,
  })
}
