import { apiFormData, apiJson } from './client'
import {
  companyIsActive,
  getAdminCompany,
  listAdminCompanies,
  type AdminCompanyDetail,
} from './adminCompanies'
import type { CompanyDocument } from './companyDocuments'

export type ClientListItem = {
  company_id: number
  auth_user_id?: string
  company_uuid?: string
  company_name: string
  company_email?: string | null
  is_active?: boolean
  documents?: CompanyDocument[]
}

export type ClientContact = {
  id: string
  name: string
  email?: string | null
  role?: string | null
  country?: string | null
  kind: 'owner' | 'member'
}

export type ClientMember = {
  member_id: number
  name: string
  contact_email?: string | null
  designation?: string
  country?: string
}

export type CompanyHiredCandidate = {
  candidate_id: number
  name: string
  job_id: number
  job_ad_title: string
  candidate_status: string
  company_id: number
  company_name: string
}

export type CompanyHiredCandidatesResponse = {
  company_id: number
  company_name: string
  total: number
  candidates: CompanyHiredCandidate[]
}

export type CompanyNoteAttachment = {
  file_name: string
  content_type: string
  display_url: string
}

export type CompanyNote = {
  id: number
  company_id: number
  body: string | null
  attachments: CompanyNoteAttachment[]
  created_by: string
  created_by_type: string
  created_by_name: string
  recruiter_id?: number | null
  created_at: string
}

export type CompanyNotesResponse = {
  company_id: number
  total: number
  notes: CompanyNote[]
}

function asMembersResponse(input: unknown): ClientMember[] {
  const d = input as Record<string, unknown> | unknown[] | null
  if (Array.isArray(d) && d.length && Array.isArray((d[0] as Record<string, unknown>)?.members)) {
    return (d[0] as { members: ClientMember[] }).members
  }
  if (d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.members)) {
    return d.members as ClientMember[]
  }
  if (Array.isArray(d)) return d as ClientMember[]
  return []
}

export async function listClientsForUser(
  role: 'admin' | 'recruiter',
  userId: string,
): Promise<ClientListItem[]> {
  if (role === 'admin') {
    const list = await listAdminCompanies()
    return (Array.isArray(list) ? list : []).map((c) => ({
      company_id: c.company_id,
      auth_user_id: c.auth_user_id,
      company_uuid: c.company_uuid,
      company_name: c.company_name?.trim() || '—',
      company_email: c.company_email?.trim() || null,
      is_active: companyIsActive(c),
      documents: c.documents ?? [],
    }))
  }
  const raw = await apiJson<unknown>(`/companies?user_uuid=${encodeURIComponent(userId)}`)
  const arr = Array.isArray(raw) ? raw : []
  if (arr.length > 0) {
    return (arr as Array<{ company_id?: number; company_uuid?: string; company_name?: string }>)
      .filter((c) => c.company_id != null)
      .map((c) => ({
        company_id: Number(c.company_id),
        company_uuid: c.company_uuid,
        company_name: c.company_name?.trim() || '—',
      }))
  }
  if (Array.isArray(raw)) {
    return (raw as Array<{ company_id?: number; company_uuid?: string; company_name?: string }>)
      .filter((c) => c.company_id != null)
      .map((c) => ({
        company_id: Number(c.company_id),
        company_uuid: c.company_uuid,
        company_name: c.company_name?.trim() || '—',
      }))
  }
  return []
}

export async function getClientDetail(
  companyId: number,
  role: 'admin' | 'recruiter',
): Promise<AdminCompanyDetail | null> {
  if (role !== 'admin') return null
  try {
    return await getAdminCompany(companyId)
  } catch {
    return null
  }
}

export async function listCompanyHiredCandidates(
  companyId: number,
): Promise<CompanyHiredCandidatesResponse> {
  const res = await apiJson<CompanyHiredCandidatesResponse>(
    `/companies/${companyId}/hired-candidates`,
  )
  const candidates = Array.isArray(res?.candidates) ? res.candidates : []
  return {
    company_id: res?.company_id ?? companyId,
    company_name: res?.company_name?.trim() ?? '',
    total: res?.total ?? candidates.length,
    candidates,
  }
}

function pickNoteString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function parseCompanyNoteAttachment(raw: unknown): CompanyNoteAttachment | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const file_name = pickNoteString(o.file_name, o.filename, o.name, o.fileName)
  const display_url = pickNoteString(
    o.display_url,
    o.url,
    o.gcs_url,
    o.signed_url,
    o.download_url,
  )
  const content_type =
    pickNoteString(o.content_type, o.contentType) || 'application/octet-stream'
  if (!file_name && !display_url) return null
  return {
    file_name: file_name || 'Attachment',
    content_type,
    display_url,
  }
}

function parseCompanyNote(raw: unknown): CompanyNote | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const idRaw = o.id
  const id =
    typeof idRaw === 'number'
      ? idRaw
      : typeof idRaw === 'string'
        ? parseInt(idRaw, 10)
        : NaN
  if (!Number.isFinite(id)) return null

  let attachmentsRaw: unknown = o.attachments
  if (typeof attachmentsRaw === 'string' && attachmentsRaw.trim()) {
    try {
      attachmentsRaw = JSON.parse(attachmentsRaw) as unknown
    } catch {
      attachmentsRaw = []
    }
  }
  const attachments = Array.isArray(attachmentsRaw)
    ? attachmentsRaw
        .map(parseCompanyNoteAttachment)
        .filter((item): item is CompanyNoteAttachment => item != null)
    : []

  return {
    id,
    company_id: Number(o.company_id) || 0,
    body: typeof o.body === 'string' ? o.body : null,
    attachments,
    created_by: pickNoteString(o.created_by),
    created_by_type: pickNoteString(o.created_by_type),
    created_by_name: pickNoteString(o.created_by_name),
    recruiter_id: typeof o.recruiter_id === 'number' ? o.recruiter_id : null,
    created_at: pickNoteString(o.created_at),
  }
}

export async function listCompanyNotes(companyId: number): Promise<CompanyNotesResponse> {
  const res = await apiJson<unknown>(`/companies/${companyId}/notes`)
  if (import.meta.env.DEV) {
    console.log('[CompanyNotes] listCompanyNotes raw response', res)
  }
  const obj =
    res && typeof res === 'object' && !Array.isArray(res)
      ? (res as Record<string, unknown>)
      : {}
  const notesRaw = Array.isArray(obj.notes) ? obj.notes : []
  const notes = notesRaw
    .map(parseCompanyNote)
    .filter((note): note is CompanyNote => note != null)
  if (import.meta.env.DEV) {
    console.log('[CompanyNotes] listCompanyNotes parsed', {
      companyId,
      total: notes.length,
      notes: notes.map((n) => {
        const raw = notesRaw.find(
          (item) =>
            item &&
            typeof item === 'object' &&
            Number((item as Record<string, unknown>).id) === n.id,
        ) as Record<string, unknown> | undefined
        return {
          id: n.id,
          bodyPreview: n.body?.slice(0, 40) ?? null,
          rawAttachments: raw?.attachments,
          parsedAttachments: n.attachments,
        }
      }),
    })
  }
  return {
    company_id: Number(obj.company_id) || companyId,
    total: typeof obj.total === 'number' ? obj.total : notes.length,
    notes,
  }
}

export async function createCompanyNote(
  companyId: number,
  args: { body?: string; files?: File[] },
): Promise<unknown> {
  const formData = new FormData()
  const body = args.body?.trim()
  if (body) formData.append('body', body)
  for (const file of args.files ?? []) {
    formData.append('files', file)
  }

  if (import.meta.env.DEV) {
    const payload: Record<string, unknown> = { companyId, body: body ?? null }
    const formEntries: Array<{ key: string; value: unknown }> = []
    for (const [key, value] of formData.entries()) {
      formEntries.push({
        key,
        value:
          value instanceof File
            ? { name: value.name, size: value.size, type: value.type }
            : value,
      })
    }
    payload.formEntries = formEntries
    console.log('[CompanyNotes] createCompanyNote request', payload)
  }

  try {
    const res = await apiFormData<unknown>(`/companies/${companyId}/notes`, formData)
    if (import.meta.env.DEV) {
      console.log('[CompanyNotes] createCompanyNote success', res)
    }
    return res
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('[CompanyNotes] createCompanyNote failed', err)
    }
    throw err
  }
}

export async function listClientMembers(companyId: number): Promise<ClientMember[]> {
  try {
    const res = await apiJson<unknown>(
      `/admin/company-members?company_id=${encodeURIComponent(String(companyId))}`,
    )
    return asMembersResponse(res)
  } catch {
    return []
  }
}

export function detailToContacts(
  detail: AdminCompanyDetail | null,
  members: ClientMember[],
): ClientContact[] {
  const contacts: ClientContact[] = []
  if (detail) {
    const ownerName = detail.owner_name?.trim() || detail.name?.trim()
    const ownerEmail =
      detail.owner_email?.trim() ||
      detail.company_email?.trim() ||
      detail.email?.trim() ||
      null
    if (ownerName || ownerEmail) {
      contacts.push({
        id: 'owner',
        name: ownerName || 'Company owner',
        email: ownerEmail,
        role: 'Company admin',
        kind: 'owner',
      })
    }
  }
  for (const m of members) {
    contacts.push({
      id: `member-${m.member_id}`,
      name: m.name?.trim() || '—',
      email: m.contact_email ?? null,
      role: m.designation?.trim() || 'Team member',
      country: m.country?.trim() || null,
      kind: 'member',
    })
  }
  return contacts
}

