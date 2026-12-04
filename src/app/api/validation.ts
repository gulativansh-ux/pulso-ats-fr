import type { ApiError } from './client'

type ValidationErrorItem = {
  loc?: Array<string | number>
  msg?: string
}

export function getFieldErrors(err: unknown) {
  const apiErr = err as ApiError
  const details: any = apiErr?.details as any
  const detail = details?.detail

  const out: Record<string, string> = {}
  if (!Array.isArray(detail)) return out

  for (const item of detail as ValidationErrorItem[]) {
    const loc = item?.loc ?? []
    const msg = item?.msg
    const field = loc.length >= 2 && loc[0] === 'body' ? String(loc[1]) : null
    if (field && typeof msg === 'string' && msg.trim()) out[field] = msg
  }
  return out
}

