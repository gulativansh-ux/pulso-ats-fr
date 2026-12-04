import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { buildJobDescriptionPrefillFromRequest } from '../shared/jobDescriptionPrefill'
import type { JobRequestPending } from './JobRequestsContext'

/**
 * Accepts a pending job request, then navigates to Job Description with fields prefilled from the request.
 */
export function useAcceptJobRequestAndNavigate() {
  const navigate = useNavigate()

  return useCallback(
    async (r: JobRequestPending) => {
      const jobDescriptionPrefill = buildJobDescriptionPrefillFromRequest(r)
      navigate('/jobs', {
        state: {
          jobDescriptionPrefill,
          pendingJobRequestIdToAccept: r.request_id,
        },
      })
    },
    [navigate],
  )
}
