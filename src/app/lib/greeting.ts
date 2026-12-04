export function getFirstName(fullName?: string | null) {
  const trimmed = fullName?.trim()
  if (!trimmed) return 'there'
  return trimmed.split(/\s+/)[0] ?? 'there'
}

/** Local time-of-day greeting (morning / afternoon / evening / night). */
export function getTimeGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  if (hour >= 17 && hour < 22) return 'Good evening'
  return 'Good night'
}

export function getDashboardEyebrow(role: string | undefined) {
  if (role === 'admin') return 'RECRUITER WORKSPACE'
  if (role === 'recruiter') return 'RECRUITER WORKSPACE'
  if (role === 'company' || role === 'company_member') return 'CLIENT PORTAL'
  return 'WORKSPACE'
}
