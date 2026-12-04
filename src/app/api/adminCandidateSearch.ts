import { apiJson } from './client'
import type { JobRecruitersFields } from '../shared/jobRecruiters'

/** Flat candidate + job row from `GET /admin/candidates`. */
export type AdminCandidateSearchItem = JobRecruitersFields & {
  candidate_id: number
  name?: string | null
  linkedin_profile_urls?: string | null
  linkedin_profile_image_url?: string | null
  profile_image_url?: string | null
  candidate_source?: string | null
  candidate_status?: string | null
  application_status?: string | null
  rating?: string | null
  rating_color?: string | null
  job_id: number
  job_title?: string | null
  client?: string | null
  company_logo_url?: string | null
  created_at?: string | null
}

export type AdminCandidateSearchOut = {
  total?: number
  total_entries?: number
  page?: number
  page_size?: number
  candidates?: AdminCandidateSearchItem[]
  items?: AdminCandidateSearchItem[]
  results?: AdminCandidateSearchItem[]
  data?: AdminCandidateSearchItem[]
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function pickNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim()) {
      const n = Number(value)
      if (Number.isFinite(n)) return n
    }
  }
  return undefined
}

function pickString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string') return value
  }
  return null
}

function normalizeSearchItem(raw: unknown): AdminCandidateSearchItem | null {
  const o = asRecord(raw)
  if (!o) return null
  const nestedJob = asRecord(o.job)
  const candidateId = pickNumber(o.candidate_id, o.id)
  const jobId = pickNumber(o.job_id, nestedJob?.job_id, nestedJob?.id)
  if (candidateId == null || jobId == null) return null

  return {
    candidate_id: candidateId,
    name: pickString(o.name, o.candidate_name),
    linkedin_profile_urls: pickString(
      o.linkedin_profile_urls,
      o.linkedin_profile_url,
    ),
    linkedin_profile_image_url: pickString(
      o.linkedin_profile_image_url,
      nestedJob?.linkedin_profile_image_url,
    ),
    profile_image_url: pickString(o.profile_image_url),
    candidate_source: pickString(o.candidate_source, o.source),
    candidate_status: pickString(o.candidate_status, o.status, o.stage),
    application_status: pickString(o.application_status),
    rating: pickString(o.rating),
    rating_color: pickString(o.rating_color),
    job_id: jobId,
    job_title: pickString(o.job_title, nestedJob?.job_title, nestedJob?.title),
    client: pickString(o.client, o.company, nestedJob?.client, nestedJob?.company),
    company_logo_url: pickString(
      o.company_logo_url,
      nestedJob?.company_logo_url,
    ),
    created_at: pickString(o.created_at, nestedJob?.created_at),
    recruiter_id: pickNumber(o.recruiter_id, nestedJob?.recruiter_id) ?? null,
    recruiter_name: pickString(o.recruiter_name, nestedJob?.recruiter_name),
    recruiter_ids: Array.isArray(o.recruiter_ids)
      ? (o.recruiter_ids as number[])
      : Array.isArray(nestedJob?.recruiter_ids)
        ? (nestedJob!.recruiter_ids as number[])
        : null,
    recruiters: Array.isArray(o.recruiters)
      ? (o.recruiters as JobRecruitersFields['recruiters'])
      : Array.isArray(nestedJob?.recruiters)
        ? (nestedJob!.recruiters as JobRecruitersFields['recruiters'])
        : null,
    recruiter_names: Array.isArray(o.recruiter_names)
      ? (o.recruiter_names as string[])
      : Array.isArray(nestedJob?.recruiter_names)
        ? (nestedJob!.recruiter_names as string[])
        : null,
  }
}

export function normalizeAdminCandidateSearch(
  raw: unknown,
): { total: number; candidates: AdminCandidateSearchItem[] } {
  const record = asRecord(raw)
  const listRaw = Array.isArray(raw)
    ? raw
    : Array.isArray(record?.candidates)
      ? record.candidates
      : Array.isArray(record?.items)
        ? record.items
        : Array.isArray(record?.results)
          ? record.results
          : Array.isArray(record?.data)
            ? record.data
            : []

  const candidates = listRaw
    .map(normalizeSearchItem)
    .filter((item): item is AdminCandidateSearchItem => item != null)

  const total =
    pickNumber(record?.total_entries, record?.total, record?.count) ??
    candidates.length

  return { total, candidates }
}

/** One filter option from `GET /admin/candidates`, counted across all pages. */
export type AdminCandidateFacet = {
  value: string
  label?: string | null
  count: number
}

export type AdminCandidateFacets = {
  /** Raw candidate_status values: one pipeline stage may appear in several spellings. */
  stages: AdminCandidateFacet[]
  rejected: number
  companies: AdminCandidateFacet[]
  jobs: AdminCandidateFacet[]
}

export type AdminCandidateListFilters = {
  /** Matched against name, email and LinkedIn URL. */
  q?: string
  /** Raw candidate_status values, from facets.stages. */
  stages?: string[]
  rejected?: boolean
  /** The job's client name. */
  company?: string
  jobId?: string
}

const EMPTY_FACETS: AdminCandidateFacets = {
  stages: [],
  rejected: 0,
  companies: [],
  jobs: [],
}

export async function listAdminCandidates(
  params: AdminCandidateListFilters & { page?: number; pageSize?: number },
): Promise<{
  total: number
  candidates: AdminCandidateSearchItem[]
  facets: AdminCandidateFacets
}> {
  const qs = new URLSearchParams({
    page: String(params.page ?? 0),
    page_size: String(params.pageSize ?? 20),
  })
  if (params.q?.trim()) qs.set('q', params.q.trim())
  for (const stage of params.stages ?? []) qs.append('stage', stage)
  if (params.rejected) qs.set('rejected', 'true')
  if (params.company) qs.set('company', params.company)
  if (params.jobId) qs.set('job_id', params.jobId)
  const res = await apiJson<unknown>(`/admin/candidates?${qs.toString()}`)
  const facets = asRecord(asRecord(res)?.facets)
  return {
    ...normalizeAdminCandidateSearch(res),
    facets: facets
      ? {
          stages: (facets.stages as AdminCandidateFacet[] | undefined) ?? [],
          rejected: pickNumber(facets.rejected) ?? 0,
          companies: (facets.companies as AdminCandidateFacet[] | undefined) ?? [],
          jobs: (facets.jobs as AdminCandidateFacet[] | undefined) ?? [],
        }
      : EMPTY_FACETS,
  }
}
