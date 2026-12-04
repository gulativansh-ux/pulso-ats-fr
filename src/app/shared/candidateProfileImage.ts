import { apiFormData } from '../api/client'

const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024

export type CandidateProfileImageFields = {
  profile_image_url?: string | null
  linkedin_profile_image_url?: string | null
  /** Sometimes scrapers put a photo URL here instead of a profile page. */
  linkedin_profile_urls?: string | null
}

export function isLikelyProfileImageUrl(raw: string | null | undefined): boolean {
  const url = raw?.trim()
  if (!url || !/^https?:\/\//i.test(url)) return false
  if (/media\.licdn\.com/i.test(url) || /\.licdn\.com\//i.test(url)) return true
  if (/\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i.test(url)) return true
  return false
}

/** First http(s) URL in a comma/space-separated field that looks like an image. */
export function firstLikelyProfileImageUrl(
  raw: string | null | undefined,
): string | undefined {
  if (!raw?.trim()) return undefined
  const parts = raw
    .split(/[,;\s|]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  for (const part of parts) {
    if (isLikelyProfileImageUrl(part)) return part
  }
  return undefined
}

/**
 * Prefer uploaded/GCS `profile_image_url`, then LinkedIn photo URL.
 * Do not treat a LinkedIn profile page (`linkedin.com/in/...`) as an image.
 */
export function pickCandidateProfileImageUrl(
  res: CandidateProfileImageFields,
): string | undefined {
  const uploaded = res.profile_image_url?.trim()
  if (uploaded) return uploaded
  const linkedinPhoto = res.linkedin_profile_image_url?.trim()
  if (linkedinPhoto && isLikelyProfileImageUrl(linkedinPhoto)) return linkedinPhoto
  if (linkedinPhoto && /^https?:\/\//i.test(linkedinPhoto)) return linkedinPhoto
  return firstLikelyProfileImageUrl(res.linkedin_profile_urls)
}

export type CandidateProfileImageUploadResponse = {
  candidate_id: number
  profile_image_gcs_url: string
  profile_image_url: string
}

export function validateCandidateProfileImageFile(file: File): string | null {
  const typeOk =
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    /\.(jpe?g|png)$/i.test(file.name)
  if (!typeOk) return 'Profile photo must be a JPEG or PNG file.'
  if (file.size > PROFILE_IMAGE_MAX_BYTES) return 'Profile photo must be 5 MB or smaller.'
  return null
}

export async function uploadCandidateProfileImage(
  candidateId: number,
  userUuid: string,
  file: File,
): Promise<CandidateProfileImageUploadResponse> {
  const validationError = validateCandidateProfileImageFile(file)
  if (validationError) throw new Error(validationError)

  const formData = new FormData()
  formData.append('user_uuid', userUuid)
  formData.append('file', file)
  return apiFormData<CandidateProfileImageUploadResponse>(
    `/candidates/${candidateId}/profile-image`,
    formData,
  )
}
