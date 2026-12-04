import { apiJson, apiPublicJson } from './client'
import type { CandidateDetailResponse } from '../shared/candidateDetailApi'

export const PUBLIC_CANDIDATE_SHARE_UNAVAILABLE =
  'Share link is invalid or no longer available'

export type CandidateShareStatus = 'active' | 'inactive'

export type CandidateShareEntry = {
  email: string
  share_status: CandidateShareStatus | string
}

export type CreateCandidateSharePayload = {
  emails: string[]
  subject?: string | null
  body?: string | null
  /** When true, backend should send the body as HTML (`text/html`). */
  is_html?: boolean
}

export type CreateCandidateShareItemStatus =
  | 'created'
  | 'existing'
  | 'reactivated'

export type CreateCandidateShareItem = {
  email: string
  status: CreateCandidateShareItemStatus | string
}

export type CreateCandidateShareResponse = {
  candidate_id: number
  items: CreateCandidateShareItem[]
}

export type SendCandidateSharePayload = {
  emails: string[]
}

export type SendCandidateShareItem = {
  email: string
  sent: boolean
  detail: string | null
}

export type SendCandidateShareResponse = {
  candidate_id: number
  items: SendCandidateShareItem[]
}

export type RevokeCandidateSharePayload = {
  emails: string[]
}

export type RevokeCandidateShareItem = {
  email: string
  status: 'revoked' | string
  detail: string | null
}

export type RevokeCandidateShareResponse = {
  candidate_id: number
  items: RevokeCandidateShareItem[]
}

export type CandidatePublicShareResponse = {
  candidate_id: number
  public_share_url: string | null
  public_share_active: boolean
}

export type CandidatePublicShareState = {
  public_share_url: string | null
  public_share_active: boolean
}

/** Public magic-link payload (subset + extras aligned with candidate detail). */
export type PublicCandidateShareResponse = CandidateDetailResponse & {
  location?: string | null
  location_country?: string | null
  company_name?: string | null
  client_company_name?: string | null
  skills?: string[]
  certifications?: string[]
}

export function parsePublicShareState(
  res: Pick<CandidateDetailResponse, 'public_share_url' | 'public_share_active'>,
): CandidatePublicShareState {
  const url =
    typeof res.public_share_url === 'string' && res.public_share_url.trim()
      ? res.public_share_url.trim()
      : null
  return {
    public_share_url: url,
    public_share_active: res.public_share_active === true,
  }
}

export function isShareRevoked(item: RevokeCandidateShareItem | undefined): boolean {
  if (!item) return false
  const status = String(item.status ?? '').trim().toLowerCase()
  if (status === 'revoked') return true
  const detail = (item.detail ?? '').trim().toLowerCase()
  return detail === 'already inactive' || detail === 'share not found'
}

export async function listCandidateShares(
  candidateId: number,
): Promise<CandidateShareEntry[]> {
  return apiJson<CandidateShareEntry[]>(`/candidates/${candidateId}/shares`)
}

export async function createCandidateShares(
  candidateId: number,
  payload: CreateCandidateSharePayload,
): Promise<CreateCandidateShareResponse> {
  return apiJson<CreateCandidateShareResponse>(`/candidates/${candidateId}/share`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function sendCandidateShares(
  candidateId: number,
  payload: SendCandidateSharePayload,
): Promise<SendCandidateShareResponse> {
  return apiJson<SendCandidateShareResponse>(
    `/candidates/${candidateId}/share/send`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export async function revokeCandidateShares(
  candidateId: number,
  payload: RevokeCandidateSharePayload,
): Promise<RevokeCandidateShareResponse> {
  return apiJson<RevokeCandidateShareResponse>(`/candidates/${candidateId}/share`, {
    method: 'DELETE',
    body: JSON.stringify(payload),
  })
}

export async function enableCandidatePublicShare(
  candidateId: number,
): Promise<CandidatePublicShareResponse> {
  return apiJson<CandidatePublicShareResponse>(
    `/candidates/${candidateId}/share/public`,
    { method: 'POST' },
  )
}

export async function disableCandidatePublicShare(
  candidateId: number,
): Promise<CandidatePublicShareResponse> {
  return apiJson<CandidatePublicShareResponse>(
    `/candidates/${candidateId}/share/public`,
    { method: 'DELETE' },
  )
}

export async function fetchPublicCandidateByShareToken(
  shareToken: string,
): Promise<PublicCandidateShareResponse> {
  const token = shareToken.trim()
  const qs = new URLSearchParams({ shareToken: token })
  return apiPublicJson<PublicCandidateShareResponse>(
    `/public/candidate?${qs.toString()}`,
  )
}
