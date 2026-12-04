import { apiJson } from './client'

export type DeleteCandidateFromJobPayload = {
  request_initiated_by_id: string
  job_id: number
  candidate_id: number
}

export async function deleteCandidateFromJob(
  payload: DeleteCandidateFromJobPayload,
): Promise<unknown> {
  return apiJson<unknown>('/candidates/from-job', {
    method: 'DELETE',
    body: JSON.stringify(payload),
  })
}
