import { duplicateCandidateTitle } from '../shared/duplicateCandidateCopy'

export type CandidateInsertedEvent = {
  linkedinUrl: string
  name: string
  candidate_id: number | null
  job_name: string
  job_id: number | null
  /** Background job hit an existing candidate: `candidate_id` is that existing profile. */
  duplicate: boolean
  /** That existing candidate was rejected/underrated and is now back in In Consideration. */
  reactivated: boolean
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function parseCandidateInsertedEvent(raw: unknown): CandidateInsertedEvent | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const name = asString(data.name)
  const linkedinUrl = asString(data.linkedinUrl) || asString(data.linkedin_url)
  const candidate_id = asNumber(data.candidate_id)
  const job_name = asString(data.job_name) || asString(data.jobName)
  const job_id = asNumber(data.job_id) ?? asNumber(data.jobId)
  const duplicate = data.duplicate === true
  const reactivated = data.reactivated === true

  if (!name && !linkedinUrl && candidate_id == null) return null

  return {
    name,
    linkedinUrl,
    candidate_id,
    job_name,
    job_id,
    duplicate,
    reactivated,
  }
}

export function candidateInsertedNotificationCopy(event: CandidateInsertedEvent): {
  title: string
  body: string
} {
  const name = event.name || 'Unknown'
  const jobSuffix = event.job_name ? ` for ${event.job_name}` : ''

  if (event.duplicate) {
    const onJob = `${name} is already on this job${jobSuffix ? ` (${event.job_name})` : ''}.`
    return {
      title: duplicateCandidateTitle(event.reactivated),
      body: event.reactivated
        ? `${onJob} No new candidate was created — they were moved back into In Consideration. Open their profile to carry on.`
        : `${onJob} No new candidate was created — open the existing profile to review them.`,
    }
  }

  const body = event.linkedinUrl
    ? `The candidate ${name} with ${event.linkedinUrl} is now processed${jobSuffix}.`
    : `The candidate ${name} is now processed${jobSuffix}.`

  return { title: 'Candidate processed', body }
}
