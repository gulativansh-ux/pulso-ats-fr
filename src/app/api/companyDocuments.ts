import { apiFormData, apiGetJson } from './client'

export type CompanyDocument = {
  id: number
  company_id: number
  auth_user_id?: string
  file_name: string
  content_type: string
  display_url: string | null
  uploaded_by: string
  created_at: string
}

export type CompanyDocumentsListResponse = {
  company_id: number
  auth_user_id: string
  items: CompanyDocument[]
}

type CompanyRow = { company_id?: number; company_name?: string | null }

export async function resolveCompanyIdForUser(
  authUserId: string,
  companyName?: string | null,
): Promise<number | null> {
  const companies = await apiGetJson<CompanyRow[]>(
    `/companies?user_uuid=${encodeURIComponent(authUserId)}`,
  )
  const list = Array.isArray(companies) ? companies : []
  const byName = companyName?.trim()
    ? list.find(
        (c) =>
          c.company_name?.trim().toLowerCase() === companyName.trim().toLowerCase(),
      )
    : null
  const picked = byName ?? list.find((c) => c.company_id != null)
  const id = picked?.company_id
  return id != null && Number.isFinite(Number(id)) ? Number(id) : null
}

export async function listCompanyDocuments(
  companyId: number,
  authUserId: string,
): Promise<CompanyDocumentsListResponse> {
  const q = new URLSearchParams({
    company_id: String(companyId),
    auth_user_id: authUserId,
  })
  return apiGetJson<CompanyDocumentsListResponse>(`/companies/documents?${q}`)
}

export async function uploadCompanyDocuments(
  companyId: number,
  files: File[],
): Promise<CompanyDocument | CompanyDocument[]> {
  const formData = new FormData()
  formData.append('company_id', String(companyId))
  for (const file of files) {
    formData.append('files', file)
  }
  return apiFormData<CompanyDocument | CompanyDocument[]>('/companies/documents', formData)
}

function openSignedDocumentUrl(displayUrl: string | null | undefined): boolean {
  const url = displayUrl?.trim()
  if (!url) return false
  window.open(url, '_blank', 'noopener,noreferrer')
  return true
}

/** View file in a new browser tab (signed `display_url` from list API). */
export function viewCompanyDocumentUrl(
  displayUrl: string | null | undefined,
): boolean {
  return openSignedDocumentUrl(displayUrl)
}

/** Open / download via signed `display_url` from the list API (no extra fetch). */
export function openCompanyDocumentUrl(
  displayUrl: string | null | undefined,
): boolean {
  return openSignedDocumentUrl(displayUrl)
}
