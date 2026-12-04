/**
 * Titles shown when an add resolves to a candidate who is already on the job.
 *
 * Shared so the save modal and the background-job notification cannot drift apart —
 * the bodies differ per surface, but a recruiter should read the same headline either way.
 */

export const DUPLICATE_CANDIDATE_TITLE = 'Candidate already exists'
export const DUPLICATE_REACTIVATED_TITLE = 'Candidate moved to In Consideration'

/** `reactivated` = the existing candidate was pulled back into In Consideration by this add. */
export function duplicateCandidateTitle(reactivated: boolean): string {
  return reactivated ? DUPLICATE_REACTIVATED_TITLE : DUPLICATE_CANDIDATE_TITLE
}
