export type UserRole = 'admin' | 'company' | 'company_member' | 'recruiter'

/** Values backend expects on job/candidate `created_by_type` fields */
export type ApiCreatedByRole = 'admin' | 'company' | 'recruiter'

export type AuthUser = {
  id: string
  name: string
  email: string
  role: UserRole
  company_name?: string | null
}

export function isCompanyScopedRole(role: UserRole): boolean {
  return role === 'company' || role === 'company_member'
}

/** Recruiters/admins accept pending job requests; company users do not. */
export function canAcceptJobRequests(role: UserRole | '' | undefined): boolean {
  return role === 'admin' || role === 'recruiter'
}

/** Email + public candidate share APIs are admin/recruiter only. */
export function canManageCandidateShare(role: UserRole | '' | undefined): boolean {
  return role === 'admin' || role === 'recruiter'
}

/** Map company_member → company for APIs that only know owner/company users */
export function toBackendCreatedByType(role: UserRole): ApiCreatedByRole {
  if (role === 'company_member') return 'company'
  return role
}

