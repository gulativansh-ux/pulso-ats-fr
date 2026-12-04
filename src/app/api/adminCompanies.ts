import { apiFormData, apiGetJson, apiJson } from './client'
import type { CompanyDocument } from './companyDocuments'

/** List row / shared identifiers */
export type AdminCompanyListItem = {
  company_id: number
  auth_user_id?: string
  company_uuid?: string
  company_name: string
  company_email?: string | null
  /** When true, owner signs in with email — show `company_email` in list UI. */
  use_email?: boolean
  login_username?: string | null
  is_active?: boolean
  active?: boolean
  deactivated?: boolean
  status?: string
  /** QA/test tenant: its jobs, job requests and candidates are hidden from admin/recruiter views on production. */
  is_test_company?: boolean
  documents?: CompanyDocument[]
}

export type AdminCompanyDetail = AdminCompanyListItem & {
  company_size?: string
  company_country?: string
  phone_number?: string
  website?: string
  industry?: string
  owner_name?: string
  owner_email?: string
  email?: string
  name?: string
  company_logo_url?: string | null
}

export type UpdateAdminCompanyBody = {
  company_name: string
  /** Owner auth email (API field `email`). */
  email?: string
  password?: string
  name?: string
  owner_name?: string
  company_size?: string
  company_country?: string
  phone_number?: string
  website?: string
  industry?: string
  /** Production only: the API rejects this field on staging. */
  is_test_company?: boolean
}

/** Edit-modal form state: includes display-only identity fields not accepted by PUT. */
export type EditAdminCompanyForm = UpdateAdminCompanyBody & {
  company_email?: string
  login_username?: string
  use_email?: boolean
}

export function companyIsActive(c: AdminCompanyListItem): boolean {
  if (typeof c.is_active === 'boolean') return c.is_active
  if (typeof c.active === 'boolean') return c.active
  if (typeof c.deactivated === 'boolean') return !c.deactivated
  const s = c.status?.toLowerCase()
  if (s === 'inactive' || s === 'deactivated' || s === 'disabled') return false
  if (s === 'active') return true
  return true
}

function normalizeDocument(item: unknown): CompanyDocument | null {
  if (!item || typeof item !== 'object') return null
  const o = item as Record<string, unknown>
  const id = Number(o.id)
  const companyId = Number(o.company_id)
  if (!Number.isFinite(id)) return null
  return {
    id,
    company_id: Number.isFinite(companyId) ? companyId : 0,
    file_name: typeof o.file_name === 'string' ? o.file_name : 'Document',
    content_type: typeof o.content_type === 'string' ? o.content_type : '',
    display_url: typeof o.display_url === 'string' ? o.display_url : null,
    uploaded_by: typeof o.uploaded_by === 'string' ? o.uploaded_by : '',
    created_at: typeof o.created_at === 'string' ? o.created_at : '',
  }
}

export function normalizeAdminCompany(item: unknown): AdminCompanyDetail | null {
  if (!item || typeof item !== 'object') return null
  const o = item as Record<string, unknown>
  const companyId = Number(o.company_id)
  if (!Number.isFinite(companyId)) return null
  const documents = Array.isArray(o.documents)
    ? o.documents
        .map(normalizeDocument)
        .filter((d): d is CompanyDocument => d != null)
    : []
  return {
    company_id: companyId,
    auth_user_id:
      typeof o.auth_user_id === 'string' ? o.auth_user_id : undefined,
    company_uuid:
      typeof o.company_uuid === 'string' ? o.company_uuid : undefined,
    company_name:
      typeof o.company_name === 'string' ? o.company_name : '—',
    company_email:
      typeof o.company_email === 'string' ? o.company_email : null,
    use_email: typeof o.use_email === 'boolean' ? o.use_email : undefined,
    login_username:
      typeof o.login_username === 'string' ? o.login_username : null,
    is_active: typeof o.is_active === 'boolean' ? o.is_active : undefined,
    active: typeof o.active === 'boolean' ? o.active : undefined,
    deactivated:
      typeof o.deactivated === 'boolean' ? o.deactivated : undefined,
    status: typeof o.status === 'string' ? o.status : undefined,
    is_test_company:
      typeof o.is_test_company === 'boolean' ? o.is_test_company : undefined,
    company_size:
      typeof o.company_size === 'string' ? o.company_size : undefined,
    company_country:
      typeof o.company_country === 'string' ? o.company_country : undefined,
    phone_number:
      typeof o.phone_number === 'string' ? o.phone_number : undefined,
    website: typeof o.website === 'string' ? o.website : undefined,
    industry: typeof o.industry === 'string' ? o.industry : undefined,
    owner_name: typeof o.owner_name === 'string' ? o.owner_name : undefined,
    owner_email:
      typeof o.owner_email === 'string' ? o.owner_email : undefined,
    email: typeof o.email === 'string' ? o.email : undefined,
    name: typeof o.name === 'string' ? o.name : undefined,
    company_logo_url:
      typeof o.company_logo_url === 'string' ? o.company_logo_url : undefined,
    documents,
  }
}

export function asAdminCompanyArray(data: unknown): AdminCompanyListItem[] {
  const raw: unknown[] = []
  if (Array.isArray(data)) raw.push(...data)
  else {
    const o = data as Record<string, unknown> | null
    if (o && typeof o === 'object') {
      if (Array.isArray(o.companies)) raw.push(...o.companies)
      else if (Array.isArray(o.items)) raw.push(...o.items)
      else if (Array.isArray(o.data)) raw.push(...o.data)
    }
  }
  return raw
    .map(normalizeAdminCompany)
    .filter((c): c is AdminCompanyDetail => c != null)
}

function unwrapCompanyDetail(data: unknown): AdminCompanyDetail {
  const o = data as Record<string, unknown> | null
  if (o && typeof o === 'object' && o.company && typeof o.company === 'object') {
    return normalizeAdminCompany(o.company) ?? (o.company as AdminCompanyDetail)
  }
  return normalizeAdminCompany(data) ?? (data as AdminCompanyDetail)
}

export async function listAdminCompanies(opts?: { includeInactive?: boolean }): Promise<AdminCompanyListItem[]> {
  const q = opts?.includeInactive ? '?include_inactive=true' : ''
  const raw = await apiJson<unknown>(`/admin/companies${q}`)
  return asAdminCompanyArray(raw)
}

export async function getAdminCompany(companyId: number): Promise<AdminCompanyDetail> {
  const raw = await apiJson<unknown>(`/admin/companies/${encodeURIComponent(String(companyId))}`)
  return unwrapCompanyDetail(raw)
}

export async function createAdminCompany(formData: FormData) {
  return apiFormData<unknown>('/admin/companies', formData)
}

export async function updateAdminCompany(companyId: number, body: UpdateAdminCompanyBody) {
  return apiJson<unknown>(`/admin/companies/${encodeURIComponent(String(companyId))}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

export async function activateAdminCompany(companyId: number) {
  return apiJson<unknown>(`/admin/companies/${encodeURIComponent(String(companyId))}/activate`, {
    method: 'PATCH',
  })
}

export async function deactivateAdminCompany(companyId: number) {
  return apiJson<unknown>(`/admin/companies/${encodeURIComponent(String(companyId))}/deactivate`, {
    method: 'PATCH',
  })
}

export async function deleteAdminCompany(companyId: number) {
  return apiJson<unknown>(`/admin/companies/${encodeURIComponent(String(companyId))}`, {
    method: 'DELETE',
  })
}

export type OwnerLoginAvailabilityResponse = {
  available: boolean
  value: string
  field: string
}

/** Encode `username` query value: safe for `&`, `=`, spaces, etc., but keep `@` literal (some backends mishandle `%40`). */
function encodeLoginUsernameQueryParam(value: string): string {
  return encodeURIComponent(value).replace(/%40/g, '@')
}

/** GET /admin/companies/login-username/available?username=… (value may be email or username). */
export async function getOwnerLoginAvailability(
  loginValue: string,
  opts?: { signal?: AbortSignal },
): Promise<OwnerLoginAvailabilityResponse> {
  const trimmed = loginValue.trim()
  const q = encodeLoginUsernameQueryParam(trimmed)
  return apiGetJson<OwnerLoginAvailabilityResponse>(
    `/admin/companies/login-username/available?username=${q}`,
    { signal: opts?.signal },
  )
}

export function detailToUpdateBody(d: AdminCompanyDetail): EditAdminCompanyForm {
  const companyEmail =
    d.company_email != null && String(d.company_email).trim()
      ? String(d.company_email).trim()
      : d.owner_email?.trim() ?? d.email?.trim() ?? ''
  const loginUsername =
    d.login_username != null && String(d.login_username).trim()
      ? String(d.login_username).trim()
      : ''
  return {
    company_name: d.company_name?.trim() ?? '',
    company_email: companyEmail,
    email: companyEmail,
    company_size: d.company_size?.trim() ?? '',
    company_country: d.company_country?.trim() ?? '',
    phone_number: d.phone_number?.trim() ?? '',
    website: d.website?.trim() ?? '',
    industry: d.industry?.trim() ?? '',
    owner_name: d.owner_name?.trim() || undefined,
    is_test_company: d.is_test_company === true,
    ...(typeof d.use_email === 'boolean' ? { use_email: d.use_email } : {}),
    ...(loginUsername !== '' || d.use_email === false
      ? { login_username: loginUsername }
      : {}),
  }
}
