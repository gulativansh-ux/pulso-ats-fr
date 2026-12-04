import { apiJson } from './client'

export type PrepSheetContentBlock = {
  heading?: string
  paragraphs?: string[]
  bullets?: string[]
  avoid?: string
  prefer?: string
}

export type PrepSheetContent = {
  schema_version?: number
  title?: string
  position?: string
  about_the_client?: string | null
  what_the_client_values?: PrepSheetContentBlock[]
  what_the_client_expects?: { intro?: string; bullets?: string[] }
  technical_topics_to_prepare?: { category?: string; bullets?: string[] }[]
  interview_process_and_structure?: { step?: string; items?: string[] }[]
  behavioral_expectations?: { intro?: string; bullets?: string[] }
  practical_tips?: PrepSheetContentBlock[]
}

export type PrepSheetResponse = {
  id: number
  candidate_id: number
  job_id: number
  company_id: number
  interviewer_type: string
  content?: PrepSheetContent | null
  requested_by: string
  created_at: string
}

function parsePrepSheet(raw: unknown): PrepSheetResponse | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = Number(o.id)
  if (!Number.isFinite(id)) return null
  return {
    id,
    candidate_id: Number(o.candidate_id) || 0,
    job_id: Number(o.job_id) || 0,
    company_id: Number(o.company_id) || 0,
    interviewer_type:
      typeof o.interviewer_type === 'string' ? o.interviewer_type : 'Technical',
    content:
      o.content && typeof o.content === 'object'
        ? (o.content as PrepSheetContent)
        : null,
    requested_by: typeof o.requested_by === 'string' ? o.requested_by : '',
    created_at: typeof o.created_at === 'string' ? o.created_at : '',
  }
}

export async function listPrepSheetsForCandidate(
  candidateId: number,
): Promise<PrepSheetResponse[]> {
  const res = await apiJson<PrepSheetResponse | PrepSheetResponse[] | null>(
    `/prep-sheets/${candidateId}`,
  )
  const list = (Array.isArray(res) ? res : res ? [res] : [])
    .map(parsePrepSheet)
    .filter((item): item is PrepSheetResponse => item != null)
  return list.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
}

export async function getPrepSheetForCandidate(
  candidateId: number,
  sheetId: number,
): Promise<PrepSheetResponse | null> {
  const list = await listPrepSheetsForCandidate(candidateId)
  return list.find((sheet) => sheet.id === sheetId) ?? null
}

export function prepSheetDocumentPath(candidateId: number, sheetId: number): string {
  return `/prep-sheets/${candidateId}/${sheetId}`
}

export function prepSheetDocumentTitle(sheet: PrepSheetResponse): string {
  const content = sheet.content
  return (
    content?.title?.trim() ||
    content?.position?.trim() ||
    `${sheet.interviewer_type} Prep Sheet`
  )
}

