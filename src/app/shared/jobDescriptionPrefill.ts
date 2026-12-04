import type { JobRequestPending } from '../jobRequests/JobRequestsContext'
import type { JobRecruitersFields } from './jobRecruiters'
import {
  allStateCodesForCountry,
  resolveLocationDataCountryKey,
} from '../components/LocationSelector'
import { firstCountryFromJobRequestField } from '../jobRequests/parseJobRequestLocation'

/** Job + stages payload from GET /jobs/:id/full (edit flow). */
export type JobFullApiTrigger = {
  trigger_id?: number
  trigger_name: string
  json_data?: Record<string, unknown> | null
}

export type JobFullApiStage = {
  stage_id: number
  job_id?: number
  stage_name: string
  sort_order?: number
  visible_to_company?: boolean
  triggers?: JobFullApiTrigger[]
}

export type JobFullApiJob = JobRecruitersFields & {
  job_id: number
  job_status?: string | null
  job_ad_title?: string | null
  job_description?: string | null
  location_country?: string | null
  /** Country display names for sourcing (preferred over ISO `location_country`). */
  location_countries?: string[] | null
  /** LinkedIn-style geo IDs for selected states/regions. */
  selected_location?: number[] | null
  /** State/region IDs (preferred on GET /jobs/:id/full). */
  location_ids_list?: number[] | string | null
  openings?: number | null
  remote_status?: string | null
  salary_min?: number | null
  salary_max?: number | null
  priority?: string | null
  seniority_level?: string | null
  additional_users?: string[] | null
  client_company_name?: string | null
  company_id?: number | null
  notes?: string | null
  tags?: string[] | null
  salary_country?: string | null
  department?: string | null
  audience_type?: string | null
  agent_candidates_count?: number | null
}

export type JobFullResponse = {
  job: JobFullApiJob
  stages: JobFullApiStage[]
}

/** `location.state` when opening Job Description from an accepted job request. */
export type JobDescriptionLocationState = {
  jobDescriptionPrefill?: JobDescriptionPrefill
  /** When set, Job Description page hydrates the form and stages from GET /jobs/:id/full */
  jobFullEdit?: JobFullResponse
  /** When present, accept this job request only after Save & Close succeeds. */
  pendingJobRequestIdToAccept?: number
}

export type JobDescriptionPrefill = {
  job_ad_title?: string
  job_description?: string
  locations?: string
  /** State/region IDs from job request `location_ids_list`. */
  selected_location_codes?: number[]
  salary_country?: string
  salary_min?: string
  salary_max?: string
  openings?: string
  client_company_name?: string
  priority?: 'low' | 'medium' | 'high'
  remote_status?: 'no_remote' | 'hybrid' | 'remote'
  notes?: string
  /** OpenAI costing rows from job request extract; merged with regenerate ids on POST /jobs. */
  openai_costing_ids?: number[]
}

/** Dedupe and merge costing ids from job request extract, regenerate, etc. */
export function collectOpenaiCostingIds(
  ...sources: Array<number[] | number | null | undefined>
): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const src of sources) {
    if (src == null) continue
    const items = Array.isArray(src) ? src : [src]
    for (const raw of items) {
      const n =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string' && /^\d+$/.test(raw)
            ? parseInt(raw, 10)
            : NaN
      if (Number.isFinite(n) && !seen.has(n)) {
        seen.add(n)
        out.push(n)
      }
    }
  }
  return out
}

export function appendOpenaiCostingId(
  prev: number[],
  id: number | null | undefined,
): number[] {
  if (id == null || !Number.isFinite(id)) return prev
  if (prev.includes(id)) return prev
  return [...prev, id]
}

/** `location.state` when opening Candidates from a job row on the Jobs list. */
export type KanbanJobLocationState = {
  kanbanJob?: {
    job_id: string
    job_title: string
    client: string
    job_description?: string
    company_logo_url?: string
  }
  openCandidateProfile?: {
    candidate_id: number
    initial_tab?: 'messages' | 'comments' | 'evaluation'
    request_type?: 'interview_request' | 'send_offer' | 'offer'
    scheduled_interview_at?: string
  }
  showRejectedCandidates?: boolean
  showUnderratedCandidates?: boolean
}

/** True if there is anything to merge into the job form (avoids skipping valid partial payloads). */
/** IDs sent as `location_ids_list` on POST /jobs and PATCH /jobs/:id/definition. */
export function buildLocationIdsListPayload(codes: number[]): number[] | undefined {
  const ids = codes
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id))
  if (!ids.length) return undefined
  return ids
}

export function jobDescriptionPrefillHasValues(p: JobDescriptionPrefill | null | undefined): boolean {
  if (!p || typeof p !== 'object') return false
  return Object.values(p).some((v) => {
    if (v == null) return false
    if (typeof v === 'string') return v.trim() !== ''
    if (Array.isArray(v)) return v.length > 0
    return true
  })
}

/** Match `low` / `medium` / `high` regardless of case (`High` and older `high`). */
export function normalizeRequestPriority(
  raw: string | null | undefined,
): JobDescriptionPrefill['priority'] {
  const u = (raw ?? '').trim().toLowerCase()
  if (u === 'low' || u === 'medium' || u === 'high') return u
  return undefined
}

/** Match create-job remote options; empty or unknown values stay unset so the form default remains. */
export function normalizeRequestRemoteStatus(
  raw: string | null | undefined,
): JobDescriptionPrefill['remote_status'] {
  const r = (raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (!r) return undefined
  if (r === 'no_remote' || r === 'no_remote_work' || r === 'on_site' || r === 'onsite') {
    return 'no_remote'
  }
  if (r === 'hybrid') return 'hybrid'
  if (r === 'remote' || r === 'fully_remote' || r === 'full_remote') return 'remote'
  return undefined
}

export function buildJobDescriptionPrefillFromRequest(r: JobRequestPending): JobDescriptionPrefill {
  const priority = normalizeRequestPriority(r.urgency)
  const remote_status = normalizeRequestRemoteStatus(r.remote_status)
  const notesParts: string[] = []
  if (r.observations?.trim()) notesParts.push(r.observations.trim())
  if (r.meeting_transcript?.trim()) notesParts.push(r.meeting_transcript.trim())
  const country = r.country?.trim()
  const locationIds = r.location_ids_list?.filter((id) => Number.isFinite(id)) ?? []
  const salaryCountry = firstCountryFromJobRequestField(country) ?? country
  const openaiCostingIds = collectOpenaiCostingIds(
    r.openai_costing_ids,
    r.openai_costing_id,
  )

  return {
    job_ad_title: r.position_title?.trim(),
    job_description: r.job_description?.trim(),
    locations: country,
    selected_location_codes: locationIds.length ? locationIds : undefined,
    salary_country: salaryCountry,
    salary_min: r.salary_min?.trim(),
    salary_max: r.salary_max?.trim(),
    openings: r.headcount?.trim(),
    client_company_name: r.client?.trim(),
    priority,
    remote_status,
    notes: notesParts.length ? notesParts.join('\n\n---\n\n') : undefined,
    ...(openaiCostingIds.length > 0 ? { openai_costing_ids: openaiCostingIds } : {}),
  }
}

type CompanyLike = { company_id: number; company_name: string }

type DraftLike = {
  job_ad_title: string
  job_description: string
  selected_location_codes: number[]
  salary_country: string
  salary_min: string
  salary_max: string
  openings: string
  client_company_id: string
  notes: string
  priority: string
  remote_status: string
}

export function applyJobDescriptionPrefill(
  prev: DraftLike,
  p: JobDescriptionPrefill,
  companies: CompanyLike[],
): DraftLike {
  let client_company_id = prev.client_company_id
  const name = p.client_company_name?.trim()
  if (name) {
    const match = companies.find(
      (c) =>
        c.company_name.trim() === name ||
        c.company_name.toLowerCase() === name.toLowerCase(),
    )
    if (match) client_company_id = String(match.company_id)
  }

  let selected_location_codes = prev.selected_location_codes
  if (p.selected_location_codes !== undefined && p.selected_location_codes.length > 0) {
    selected_location_codes = p.selected_location_codes
  } else if (p.locations !== undefined) {
    const t = String(p.locations).trim()
    if (!t) {
      selected_location_codes = []
    } else {
      const names = t
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const codes = new Set<number>()
      for (const name of names) {
        const key = resolveLocationDataCountryKey(name)
        if (key) {
          for (const id of allStateCodesForCountry(key)) codes.add(id)
        }
      }
      selected_location_codes = [...codes].sort((a, b) => a - b)
    }
  }

  return {
    ...prev,
    job_ad_title: p.job_ad_title ?? prev.job_ad_title,
    job_description: p.job_description ?? prev.job_description,
    selected_location_codes,
    salary_country: p.salary_country ?? prev.salary_country,
    salary_min: p.salary_min ?? prev.salary_min,
    salary_max: p.salary_max ?? prev.salary_max,
    openings: p.openings ?? prev.openings,
    client_company_id: client_company_id || prev.client_company_id,
    notes: p.notes ?? prev.notes,
    priority: p.priority ?? prev.priority,
    remote_status: p.remote_status ?? prev.remote_status,
  }
}
