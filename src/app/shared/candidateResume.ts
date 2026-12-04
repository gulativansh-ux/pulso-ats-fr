import { apiFormData } from '../api/client'

const RESUME_MAX_BYTES = 10 * 1024 * 1024

export type CandidateResumeUpdateResponse = {
  candidate_id: number
  job_id: number
  resume_url: string
}

export function validateCandidateResumeFile(file: File): string | null {
  const typeOk =
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!typeOk) return 'Resume must be a PDF file.'
  if (file.size > RESUME_MAX_BYTES) return 'Resume must be 10 MB or smaller.'
  return null
}

export async function updateCandidateResume(
  candidateId: number,
  jobId: number,
  file: File,
): Promise<CandidateResumeUpdateResponse> {
  const validationError = validateCandidateResumeFile(file)
  if (validationError) throw new Error(validationError)

  const formData = new FormData()
  formData.append('job_id', String(jobId))
  formData.append('file', file)
  return apiFormData<CandidateResumeUpdateResponse>(
    `/candidates/${candidateId}/resume`,
    formData,
    { method: 'PATCH' },
  )
}
