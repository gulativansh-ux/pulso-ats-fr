declare global {
  interface Window {
    clarity?: ClarityFn & { q?: unknown[][] }
  }
}

type ClarityFn = (...args: unknown[]) => void

const PROJECT_ID = import.meta.env.VITE_CLARITY_PROJECT_ID?.trim()

/** Stub queues calls until the async tag script replaces `window.clarity`. */
function ensureClarityQueue(): void {
  if (typeof window.clarity === 'function') return
  window.clarity = function (...args: unknown[]) {
    window.clarity!.q = window.clarity!.q || []
    window.clarity!.q.push(args)
  }
}

/** Ensures the Clarity queue exists when the head script has not loaded yet. */
export function initClarity(): void {
  if (!PROJECT_ID) return
  ensureClarityQueue()
}

export function setClarityPage(path: string): void {
  if (!PROJECT_ID) return
  callClarity('set', 'page', path)
}

export type ClarityUserPayload = {
  id: string
  name?: string | null
  email?: string | null
  role?: string | null
}

function callClarity(...args: unknown[]): void {
  ensureClarityQueue()
  window.clarity?.(...args)
}

/** Links sessions to a user; tags appear under Filters → Custom tags in Clarity. */
export function setClarityUser(user: ClarityUserPayload): void {
  if (!PROJECT_ID) return

  const id = user.id?.trim()
  if (!id) return

  const name = user.name?.trim() ?? ''
  const email = user.email?.trim() ?? ''
  const role = user.role?.trim() ?? ''
  const friendlyName = name || email || id

  // identify: custom-id is hashed server-side; filter by exact UUID in "Custom user ID"
  callClarity('identify', id, '', '', friendlyName)
  // set: plain custom tags — visible under Filters → Custom tags (user_id, user_email, …)
  callClarity('set', 'user_id', id)
  if (name) callClarity('set', 'user_name', name)
  if (email) callClarity('set', 'user_email', email)
  if (role) callClarity('set', 'user_role', role)
}

export function clearClarityUser(): void {
  if (!PROJECT_ID) return
  callClarity('set', 'user_id', '')
  callClarity('set', 'user_name', '')
  callClarity('set', 'user_email', '')
  callClarity('set', 'user_role', '')
}
