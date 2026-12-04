import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { ApiError } from '../api/client'
import {
  fetchPublicCandidateByShareToken,
  PUBLIC_CANDIDATE_SHARE_UNAVAILABLE,
  type PublicCandidateShareResponse,
} from '../api/candidateShare'
import { PublicCandidateShareView } from '../components/PublicCandidateShareView'
import {
  toExtractedCandidateData,
  type CandidateDetailResponse,
} from '../shared/candidateDetailApi'
import { pickCandidateProfileImageUrl } from '../shared/candidateProfileImage'

function isApiError(e: unknown): e is ApiError {
  return Boolean(e && typeof e === 'object' && 'status' in e)
}

function publicShareErrorCopy(e: unknown): string {
  if (isApiError(e) && e.status === 404) {
    return PUBLIC_CANDIDATE_SHARE_UNAVAILABLE
  }
  if (e && typeof e === 'object' && 'message' in e) {
    const message = String((e as { message: unknown }).message ?? '').trim()
    if (message) return message
  }
  return PUBLIC_CANDIDATE_SHARE_UNAVAILABLE
}

function publicCommentsOnly(
  comments: CandidateDetailResponse['candidates_comments'],
): Array<{
  comment?: string
  created_at?: string
  commenter_name?: string
}> {
  if (!Array.isArray(comments)) return []
  return comments.filter((entry) => {
    const type = String(entry.comment_type ?? '')
      .trim()
      .toLowerCase()
    if (type !== '' && type !== 'public') return false
    return String(entry.comment ?? '').trim().length > 0
  })
}

function firstNonEmpty(
  ...values: Array<string | number | null | undefined>
): string {
  for (const value of values) {
    if (value == null) continue
    const trimmed = String(value).trim()
    if (trimmed && trimmed.toLowerCase() !== 'empty') return trimmed
  }
  return ''
}

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const value = String(item ?? '').trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

export function PublicCandidateSharePage() {
  return <PublicCandidateSharePageInner />
}

function PublicCandidateSharePageInner() {
  const { shareToken: shareTokenParam } = useParams<{ shareToken: string }>()
  const shareToken = (shareTokenParam ?? '').trim()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<PublicCandidateShareResponse | null>(
    null,
  )

  useEffect(() => {
    if (!shareToken) {
      setLoading(false)
      setError(PUBLIC_CANDIDATE_SHARE_UNAVAILABLE)
      setDetail(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    void (async () => {
      try {
        const res = await fetchPublicCandidateByShareToken(shareToken)
        if (cancelled) return
        setDetail(res)
      } catch (e: unknown) {
        if (cancelled) return
        setError(publicShareErrorCopy(e))
        setDetail(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [shareToken])

  const candidate = useMemo(() => {
    if (!detail) return null
    const extracted = toExtractedCandidateData(detail)
    return {
      ...extracted,
      candidateId: undefined,
      jobId: undefined,
      companyId: undefined,
      cookiesValue: undefined,
      userAgent: undefined,
      batchId: undefined,
      interviewQuestions: undefined,
      interviewQuestionsByLevel: undefined,
    }
  }, [detail])

  const companyName = firstNonEmpty(
    detail?.company_name,
    detail?.client_company_name,
  )
  const billRate = firstNonEmpty(detail?.bill_rate)
  const locationLabel = firstNonEmpty(
    detail?.location,
    detail?.location_country,
    candidate?.address,
  )
  const skills = stringList(
    detail?.skills?.length ? detail.skills : candidate?.tags,
  )
  const certifications = stringList(detail?.certifications)

  return (
    <PublicCandidateShareView
      loading={loading}
      error={error}
      candidate={candidate}
      profileImageUrl={pickCandidateProfileImageUrl({
        profile_image_url: detail?.profile_image_url,
        linkedin_profile_image_url: detail?.linkedin_profile_image_url,
      })}
      companyName={companyName}
      billRate={billRate}
      locationLabel={locationLabel}
      skills={skills}
      certifications={certifications}
      comments={publicCommentsOnly(detail?.candidates_comments)}
    />
  )
}
