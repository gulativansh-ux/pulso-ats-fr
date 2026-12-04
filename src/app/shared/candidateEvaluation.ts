import { apiJson } from '../api/client'

export type CandidateEvaluationPatchResponse = {
  candidate_id: number
  job_id: number
  update_evaluation: boolean
  update_interview_questions: boolean
  evaluation: string | null
  interview_questions: unknown
}

export type CandidateInterviewQuestionPatchItem = {
  question: string
  rephrase_1: string
  rephrase_2: string
  why_this_question: string
}

export async function updateCandidateEvaluation(args: {
  candidateId: number
  jobId: number
  evaluationHtml: string
}): Promise<CandidateEvaluationPatchResponse> {
  return apiJson<CandidateEvaluationPatchResponse>(
    `/candidates/${args.candidateId}/evaluation`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        job_id: args.jobId,
        update_evaluation: true,
        evaluation: args.evaluationHtml,
      }),
    },
  )
}

export async function updateCandidateInterviewQuestions(args: {
  candidateId: number
  jobId: number
  interviewQuestions: CandidateInterviewQuestionPatchItem[]
}): Promise<CandidateEvaluationPatchResponse> {
  return apiJson<CandidateEvaluationPatchResponse>(
    `/candidates/${args.candidateId}/evaluation`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        job_id: args.jobId,
        update_interview_questions: true,
        interview_questions: args.interviewQuestions,
      }),
    },
  )
}

