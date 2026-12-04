import { apiJson, type ApiError } from '../api/client'
import { toBackendCreatedByType, type UserRole } from '../auth/types'
import {
  normalizeInterviewQuestionsByLevel,
  type ExtractedCandidateData,
} from '../components/CandidateProfilePanel'
import { normalizeApplicationStatus } from './applicationStatus'
import {
  normalizeCandidateLanguageFromApi,
  serializeCandidateLanguageForApi,
  type CandidateLanguageApiItem,
} from './candidateLanguage'
import { normalizePipelineStageId, toPipelineStageApiStatus } from './pipelineStage'

export type AddCandidateDraftExtras = {
  github?: string | null
  instagram?: string | null
  x?: string | null
  location_country?: string
  profile_image_url?: string | null
  linkedin_profile_image_url?: string | null
} | null

export type AddCandidateFormDraft = {
  firstName: string
  lastName: string
  emails: string[]
  phone: string
  address: string
  linkedIn: string
  tags: string
  locations: string
  rating: number
  extractedCandidate: ExtractedCandidateData
  extractedCandidateId: number | null
  extractedCandidateStatus: string
  fetchResponseExtras: AddCandidateDraftExtras
  /** From fetch-candidate-data (auto_save=false); sent back on save-candidate-data */
  openaiCostingId?: number | null
  lastSavedPayloadFingerprint: string | null
}

export type AddCandidateReturnTo = {
  pathname: string
  kanbanJob?: {
    job_id: string
    job_title: string
    client?: string
    job_description?: string
    company_logo_url?: string
  }
}

/** One previewable candidate in an add-flow batch (Next → details pagination). */
export type PendingCandidateBatchItem = {
  draft: AddCandidateFormDraft
  resumeFile: File | null
  profileImageFile: File | null
  evaluateJobId: string
  evaluateJobTitle: string
  evaluateJobClient?: string
  evaluateJobDescription?: string
  generate_IQ?: boolean | null
  /** Extract-time rating used for `/personal` generate_IQ decisions. */
  ratingBaseline?: number
}

export type PendingCandidateFromAddState = {
  fromAddCandidates: true
  draft: AddCandidateFormDraft
  evaluateJobId: string
  evaluateJobTitle: string
  evaluateJobClient?: string
  evaluateJobDescription?: string
  resumeFile: File | null
  profileImageFile: File | null
  returnTo?: AddCandidateReturnTo
  /** From "Generate interview questions?" when rating changed during create */
  generate_IQ?: boolean | null
  /** All extracted candidates from Add form; top-level fields mirror `batch[batchIndex]`. */
  batch?: PendingCandidateBatchItem[]
  batchIndex?: number
}

/** Sync top-level pending fields from a batch item (keeps single-candidate consumers working). */
export function applyBatchItemToPending(
  state: PendingCandidateFromAddState,
  item: PendingCandidateBatchItem,
  index: number,
): PendingCandidateFromAddState {
  return {
    ...state,
    draft: item.draft,
    resumeFile: item.resumeFile,
    profileImageFile: item.profileImageFile,
    evaluateJobId: item.evaluateJobId,
    evaluateJobTitle: item.evaluateJobTitle,
    evaluateJobClient: item.evaluateJobClient,
    evaluateJobDescription: item.evaluateJobDescription,
    generate_IQ: item.generate_IQ ?? null,
    batchIndex: index,
  }
}

/** Write current top-level draft back into `batch[batchIndex]`. */
export function syncPendingIntoBatch(
  state: PendingCandidateFromAddState,
  options?: { ratingBaseline?: number },
): PendingCandidateFromAddState {
  if (!state.batch?.length) return state
  const index = Math.min(
    Math.max(0, state.batchIndex ?? 0),
    state.batch.length - 1,
  )
  const prevItem = state.batch[index]
  const batch = [...state.batch]
  batch[index] = {
    draft: state.draft,
    resumeFile: state.resumeFile,
    profileImageFile: state.profileImageFile,
    evaluateJobId: state.evaluateJobId,
    evaluateJobTitle: state.evaluateJobTitle,
    evaluateJobClient: state.evaluateJobClient,
    evaluateJobDescription: state.evaluateJobDescription,
    generate_IQ: state.generate_IQ ?? null,
    ratingBaseline:
      options?.ratingBaseline ??
      prevItem?.ratingBaseline ??
      (typeof state.draft.extractedCandidate.ratingDisplay === 'number'
        ? state.draft.extractedCandidate.ratingDisplay
        : state.draft.rating),
  }
  return { ...state, batch, batchIndex: index }
}

export type ReopenAddCandidateLocationState = {
  reopenAddCandidate: true
  addCandidateRestore: PendingCandidateFromAddState
  kanbanJob?: AddCandidateReturnTo['kanbanJob']
}

export function isReopenAddCandidateLocationState(
  state: unknown,
): state is ReopenAddCandidateLocationState {
  return (
    typeof state === 'object' &&
    state != null &&
    (state as ReopenAddCandidateLocationState).reopenAddCandidate === true &&
    isPendingCandidateFromAddState(
      (state as ReopenAddCandidateLocationState).addCandidateRestore,
    )
  )
}

export function isPendingCandidateFromAddState(
  state: unknown,
): state is PendingCandidateFromAddState {
  return (
    typeof state === 'object' &&
    state != null &&
    (state as PendingCandidateFromAddState).fromAddCandidates === true &&
    typeof (state as PendingCandidateFromAddState).draft === 'object'
  )
}

type FetchCandidateDataResponse = {
  candidate_id?: number
  openai_costing_id?: number | null
  candidate_status?: string
  application_status?: string | null
  name?: string
  email?: string
  emails?: string[]
  phone?: string
  rating?: string | number
  linkedin?: string
  profile_image_url?: string | null
  linkedin_profile_image_url?: string | null
  github?: string | null
  instagram?: string | null
  x?: string | null
  address?: string
  location_country?: string
  seniority?: string
  salary_expectation?: number | string | null
  language?: CandidateLanguageApiItem[]
  candidate_tags?: string[]
  tags?: string[] | string
  location?: string
  candidate_location?: string
  preferred_location?: string
  locations?: string[]
  resume_url?: string
  videos?: ExtractedCandidateData['videos']
  summary?: string
  evaluation?: string
  interview_questions?: unknown
  /** Server notice (e.g. candidate already exists for this job). */
  message?: string | null
  /** True when the candidate already existed and no new row was created. */
  is_duplicate?: boolean
  /** True when that existing candidate was moved back into In Consideration. */
  is_reactivated?: boolean
}

function emptyToNull(s: string | undefined | null): string | null {
  const t = (s ?? '').trim()
  return t.length ? t : null
}

function formatRatingForApi(rating: number): string {
  const clamped = Math.min(5, Math.max(0, rating))
  const normalized = Number(clamped.toFixed(2))
  return `${normalized}/5`
}

/** Normalize rating to one decimal string for `/personal` (e.g. `"4.3"`). */
export function formatRatingForPersonalApi(rating: number): string {
  const clamped = Math.min(5, Math.max(0, rating))
  return String(Number(clamped.toFixed(1)))
}

export function ratingsEqual(a: number, b: number): boolean {
  return formatRatingForPersonalApi(a) === formatRatingForPersonalApi(b)
}

export type CandidatePersonalPatchPayload = {
  name: string
  email: string
  phone: string
  linkedin: string
  address: string
  seniority: string
  salary_expectation: string
  language: Array<{ lang: string; style: string | null }>
  rating: string
  generate_IQ: boolean
}

export function buildPersonalPayloadFromAddDraft(
  draft: AddCandidateFormDraft,
  generate_IQ: boolean,
): CandidatePersonalPatchPayload {
  const extracted = draft.extractedCandidate
  const name =
    [draft.firstName, draft.lastName].filter(Boolean).join(' ').trim() ||
    (extracted.name ?? '').trim()
  const emails = draft.emails.map((e) => e.trim()).filter(Boolean)
  const language = normalizeCandidateLanguageFromApi(extracted.language)
  return {
    name,
    email: emails.join(', ') || (extracted.email ?? '').trim(),
    phone: (draft.phone || extracted.phone || '').trim(),
    linkedin: (draft.linkedIn || extracted.linkedIn || '').trim(),
    address: (draft.address || extracted.address || '').trim(),
    seniority: (extracted.seniority ?? '').trim(),
    salary_expectation: (extracted.salaryExpectation ?? '').trim(),
    language: serializeCandidateLanguageForApi(language),
    rating: formatRatingForPersonalApi(draft.rating),
    generate_IQ,
  }
}

export async function patchCandidatePersonal(
  candidateId: number,
  payload: CandidatePersonalPatchPayload,
): Promise<unknown> {
  return apiJson<unknown>(`/candidates/${candidateId}/personal`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

function buildSummaryForSave(extracted: ExtractedCandidateData): string {
  if (extracted.summaryHtml?.trim()) return extracted.summaryHtml.trim()
  if (extracted.summary?.length) return extracted.summary.join('\n')
  return ''
}

function interviewQuestionsForSave(raw: unknown) {
  const norm = normalizeInterviewQuestionsByLevel(raw)
  if (!norm) {
    return { medium: [] as Array<Record<string, string>>, hard: [] as Array<Record<string, string>> }
  }
  const row = (q: {
    question: string
    rephrase1: string
    rephrase2: string
    whyThisQuestion: string
  }) => ({
    question: q.question,
    rephrase_1: q.rephrase1,
    rephrase_2: q.rephrase2,
    why_this_question: q.whyThisQuestion,
  })
  return { medium: norm.medium.map(row), hard: norm.hard.map(row) }
}

function resumeFileKey(file: File | null): string {
  if (!file) return ''
  return `${file.name}:${file.size}:${file.lastModified}`
}

function parseRatingFromApi(raw: string | number | undefined | null): number {
  if (raw == null || raw === '') return 0
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(5, Math.max(0, raw))
  }
  const s = String(raw).trim()
  const slash = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/)
  if (slash) {
    const num = parseFloat(slash[1])
    const den = parseFloat(slash[2])
    if (den > 0 && Number.isFinite(num)) {
      return Math.min(5, Math.max(0, (num / den) * 5))
    }
  }
  const n = parseFloat(s.replace(',', '.'))
  if (Number.isFinite(n)) return Math.min(5, Math.max(0, n))
  return 0
}

function normalizeEmailsFromResponse(res: FetchCandidateDataResponse): string[] {
  if (Array.isArray(res.emails) && res.emails.length > 0) {
    return res.emails.map((e) => String(e).trim()).filter(Boolean)
  }
  if (!res.email?.trim()) return ['']
  const parts = res.email
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean)
  return parts.length > 0 ? parts : [res.email.trim()]
}

function normalizeTagsFromResponse(res: FetchCandidateDataResponse): string[] {
  const raw = res.candidate_tags ?? (Array.isArray(res.tags) ? res.tags : undefined)
  if (raw?.length) {
    return raw.map((t) => String(t).trim()).filter(Boolean)
  }
  if (typeof res.tags === 'string' && res.tags.trim()) {
    return res.tags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

export function toExtractedCandidateDataFromApi(
  res: FetchCandidateDataResponse,
): ExtractedCandidateData {
  const summaryRaw = res.summary ?? ''
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(summaryRaw)
  const summary = looksLikeHtml
    ? []
    : summaryRaw
        ? summaryRaw
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : []
  const tagList = normalizeTagsFromResponse(res)
  const emailList = normalizeEmailsFromResponse(res)
  const addr = res.address
  const addressStr =
    addr != null && String(addr).trim() ? String(addr).trim() : 'Empty'
  return {
    name: res.name ?? '',
    email: emailList[0] ?? res.email ?? '',
    phone: res.phone ?? '',
    linkedIn: res.linkedin ?? '',
    github: res.github ?? undefined,
    address: addressStr,
    tags: tagList,
    seniority: res.seniority,
    salaryExpectation:
      res.salary_expectation != null ? String(res.salary_expectation) : undefined,
    summary: summary.length > 0 ? summary : !looksLikeHtml && summaryRaw ? [summaryRaw] : [],
    summaryHtml: summaryRaw ? summaryRaw : undefined,
    evaluationText: res.evaluation,
    interviewQuestionsByLevel: res.interview_questions,
    resumeUrl: res.resume_url,
    videos: res.videos,
    language: normalizeCandidateLanguageFromApi(res.language),
    ratingDisplay: parseRatingFromApi(res.rating),
    applicationStatus: normalizeApplicationStatus(res.application_status),
  }
}

export function mergeDraftIntoExtracted(
  draft: AddCandidateFormDraft,
  jobId?: string,
): ExtractedCandidateData {
  const extracted = draft.extractedCandidate
  const name =
    [draft.firstName, draft.lastName].filter(Boolean).join(' ').trim() || extracted.name
  const emails = draft.emails.map((e) => e.trim()).filter(Boolean)
  const tagsFromDraft = draft.tags
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const jobIdNum = jobId ? parseInt(jobId, 10) : undefined
  return {
    ...extracted,
    candidateId: draft.extractedCandidateId ?? extracted.candidateId,
    jobId: Number.isFinite(jobIdNum) ? jobIdNum : extracted.jobId,
    name,
    email: emails[0] ?? extracted.email,
    phone: draft.phone || extracted.phone,
    linkedIn: draft.linkedIn || extracted.linkedIn,
    address: draft.address || extracted.address,
    tags: tagsFromDraft.length > 0 ? tagsFromDraft : extracted.tags,
    ratingDisplay: draft.rating > 0 ? draft.rating : extracted.ratingDisplay,
  }
}

export function buildSaveCandidateDataPayload(
  draft: AddCandidateFormDraft,
  extracted: ExtractedCandidateData,
  jobIdNum: number,
  status: string,
  extras: AddCandidateDraftExtras,
  resumePdfValue: string,
  user: { id: string; role: string },
) {
  const name =
    [draft.firstName, draft.lastName].filter(Boolean).join(' ').trim() || extracted.name
  const emails = draft.emails.map((e) => e.trim()).filter(Boolean)
  const email = emails.join(', ') || extracted.email

  const tagsFromDraft = draft.tags.split(',').map((s) => s.trim()).filter(Boolean)
  const candidate_tags = tagsFromDraft.length > 0 ? tagsFromDraft : [...extracted.tags]

  const location_country =
    emptyToNull(extras?.location_country ?? '') ??
    emptyToNull(draft.locations?.trim() ?? '') ??
    null

  return {
    product: 'product',
    job_id: jobIdNum,
    ...(typeof draft.openaiCostingId === 'number' && Number.isFinite(draft.openaiCostingId)
      ? { openai_costing_id: draft.openaiCostingId }
      : {}),
    candidate_status: toPipelineStageApiStatus(status || 'inbox'),
    name,
    email,
    phone: (draft.phone || extracted.phone || '').trim(),
    linkedin: emptyToNull(draft.linkedIn),
    linkedin_profile_image_url: emptyToNull(extras?.linkedin_profile_image_url ?? null),
    github: extras?.github ?? null,
    instagram: extras?.instagram ?? null,
    x: extras?.x ?? null,
    address: draft.address.trim(),
    location_country,
    seniority: emptyToNull(extracted.seniority ?? ''),
    salary_expectation: emptyToNull(extracted.salaryExpectation ?? ''),
    language: serializeCandidateLanguageForApi(
      normalizeCandidateLanguageFromApi(extracted.language),
    ),
    candidate_tags,
    rating: formatRatingForApi(draft.rating),
    summary: buildSummaryForSave(extracted),
    evaluation: (extracted.evaluationText ?? '').trim(),
    interview_questions: interviewQuestionsForSave(extracted.interviewQuestionsByLevel),
    created_by_id: user.id,
    created_by_type: toBackendCreatedByType(user.role as UserRole),
    resume_pdf_base64: resumePdfValue,
  }
}

export function buildPayloadFingerprint(
  draft: AddCandidateFormDraft,
  extracted: ExtractedCandidateData,
  jobIdStr: string,
  status: string,
  extras: AddCandidateDraftExtras,
  resumeFile: File | null,
  user: { id: string; role: string },
): string {
  const jobIdNum = parseInt(jobIdStr, 10)
  if (!Number.isFinite(jobIdNum)) return ''
  return JSON.stringify(
    buildSaveCandidateDataPayload(
      draft,
      extracted,
      jobIdNum,
      status,
      extras,
      resumeFileKey(resumeFile),
      user,
    ),
  )
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const r = reader.result as string
      const base64 = r.includes(',') ? r.split(',')[1]! : r
      resolve(base64)
    }
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export type SaveCandidateFromAddResult = {
  candidateId: number | null
  extracted: ExtractedCandidateData
  draft: AddCandidateFormDraft
  profileImageUrl?: string
  /** From save-candidate-data when server returns a notice (e.g. duplicate). */
  message?: string | null
  /**
   * True when the save resolved to a candidate that already existed. Reached only
   * for a reactivated duplicate — an unchanged one comes back as a 409 instead.
   */
  isDuplicate: boolean
  /** True when that existing candidate was pulled back into In Consideration by this re-add. */
  isReactivated: boolean
}

/** 409 body from save-candidate-data when the candidate is already on the job. */
export type DuplicateCandidateError = {
  message: string
  candidateId: number
  jobId: number | null
}

/**
 * Recognise the 409 a manual add gets for a duplicate, so the caller can link
 * the recruiter to the profile that already exists. Returns null for any other error.
 */
export function parseDuplicateCandidateError(
  err: unknown,
): DuplicateCandidateError | null {
  if (!err || typeof err !== 'object' || !('status' in err)) return null
  const { status, details } = err as ApiError
  if (status !== 409) return null

  const detail = (details as { detail?: unknown } | null)?.detail
  if (!detail || typeof detail !== 'object') return null

  const d = detail as Record<string, unknown>
  if (d.code !== 'duplicate_candidate') return null

  const candidateId =
    typeof d.candidate_id === 'number' && Number.isFinite(d.candidate_id)
      ? d.candidate_id
      : null
  if (candidateId == null) return null

  const jobId =
    typeof d.job_id === 'number' && Number.isFinite(d.job_id) ? d.job_id : null
  const message =
    typeof d.message === 'string' && d.message.trim()
      ? d.message.trim()
      : 'This candidate already exists for this job.'

  return { message, candidateId, jobId }
}

export async function saveCandidateFromAddFlow(params: {
  draft: AddCandidateFormDraft
  extracted: ExtractedCandidateData
  jobId: string
  status: string
  resumeFile: File | null
  profileImageFile: File | null
  user: { id: string; role: UserRole }
  uploadProfileImage: (
    candidateId: number,
    file: File,
  ) => Promise<{ profile_image_url?: string }>
}): Promise<SaveCandidateFromAddResult> {
  const jobIdNum = parseInt(params.jobId, 10)
  if (!Number.isFinite(jobIdNum)) {
    throw new Error('Invalid job')
  }
  const base64 = params.resumeFile ? await readFileAsBase64(params.resumeFile) : ''
  const payload = buildSaveCandidateDataPayload(
    params.draft,
    params.extracted,
    jobIdNum,
    params.status,
    params.draft.fetchResponseExtras,
    base64,
    { id: params.user.id, role: toBackendCreatedByType(params.user.role) },
  )
  const res = await apiJson<FetchCandidateDataResponse>('/candidates/save-candidate-data', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const isDuplicate = res.is_duplicate === true
  let profileImageUrl: string | undefined
  const savedCandidateId = res.candidate_id ?? params.draft.extractedCandidateId
  // A duplicate returns the EXISTING candidate's id. Uploading here would overwrite
  // their photo with one picked for a candidate that was never created.
  if (!isDuplicate && params.profileImageFile && savedCandidateId != null) {
    const uploadRes = await params.uploadProfileImage(
      savedCandidateId,
      params.profileImageFile,
    )
    profileImageUrl = uploadRes.profile_image_url
    res.profile_image_url = uploadRes.profile_image_url
  }
  const newExtracted = toExtractedCandidateDataFromApi(res)
  const nameParts = (res.name ?? '').trim().split(/\s+/)
  const firstName = nameParts[0] ?? ''
  const lastName = nameParts.slice(1).join(' ')
  const emails = normalizeEmailsFromResponse(res)
  const tagsJoined =
    Array.isArray(res.candidate_tags) && res.candidate_tags.length > 0
      ? res.candidate_tags.map((t) => String(t).trim()).join(', ')
      : params.draft.tags

  const mergedDraft: AddCandidateFormDraft = {
    ...params.draft,
    firstName,
    lastName,
    emails: emails.length > 0 ? emails : params.draft.emails,
    phone: res.phone ?? params.draft.phone,
    address:
      res.address != null && String(res.address).trim()
        ? String(res.address).trim()
        : params.draft.address,
    linkedIn: res.linkedin ?? params.draft.linkedIn,
    tags: tagsJoined,
    locations: res.location_country ?? params.draft.locations,
    rating: parseRatingFromApi(res.rating),
    extractedCandidate: newExtracted,
    extractedCandidateId: res.candidate_id ?? params.draft.extractedCandidateId,
    extractedCandidateStatus: normalizePipelineStageId(
      res.candidate_status ?? params.draft.extractedCandidateStatus,
    ),
    fetchResponseExtras: {
      github: res.github ?? null,
      instagram: res.instagram ?? null,
      x: res.x ?? null,
      location_country: res.location_country,
      profile_image_url: res.profile_image_url ?? null,
      linkedin_profile_image_url: res.linkedin_profile_image_url ?? null,
    },
    openaiCostingId: res.openai_costing_id ?? params.draft.openaiCostingId ?? null,
  }
  const fp = buildPayloadFingerprint(
    mergedDraft,
    newExtracted,
    params.jobId,
    mergedDraft.extractedCandidateStatus ?? 'inbox',
    mergedDraft.fetchResponseExtras,
    params.resumeFile,
    { id: params.user.id, role: toBackendCreatedByType(params.user.role) },
  )
  mergedDraft.lastSavedPayloadFingerprint = fp

  const serverMessage =
    typeof res.message === 'string' && res.message.trim()
      ? res.message.trim()
      : null

  return {
    candidateId: res.candidate_id ?? savedCandidateId ?? null,
    extracted: newExtracted,
    draft: mergedDraft,
    profileImageUrl:
      profileImageUrl ??
      (res.profile_image_url?.trim() ||
        res.linkedin_profile_image_url?.trim() ||
        undefined),
    message: serverMessage,
    isDuplicate,
    isReactivated: res.is_reactivated === true,
  }
}

type RestoredCandidateDraft = {
  firstName: string
  lastName: string
  emails: string[]
  phone: string
  address: string
  role: string
  roleId: string
  locations: string
  linkedIn: string
  linkedinImportInput: string
  tags: string
  rating: number
  comment: string
  resumeFile: File | null
  profileImageFile: File | null
  profileImagePreviewUrl: string | null
  extractedCandidate: ExtractedCandidateData
  extractedCandidateId: number | null
  extractedCandidateStatus: string
  extractError: string | null
  fetchResponseExtras: AddCandidateDraftExtras
  openaiCostingId: number | null
  lastSavedPayloadFingerprint: string | null
}

function batchItemToRestoredDraft(item: PendingCandidateBatchItem): RestoredCandidateDraft {
  let profileImagePreviewUrl: string | null = null
  if (item.profileImageFile) {
    profileImagePreviewUrl = URL.createObjectURL(item.profileImageFile)
  }
  const { draft } = item
  return {
    firstName: draft.firstName,
    lastName: draft.lastName,
    emails: draft.emails,
    phone: draft.phone,
    address: draft.address,
    role: item.evaluateJobTitle,
    roleId: item.evaluateJobId,
    locations: draft.locations,
    linkedIn: draft.linkedIn,
    linkedinImportInput: '',
    tags: draft.tags,
    rating: draft.rating,
    comment: '',
    resumeFile: item.resumeFile,
    profileImageFile: item.profileImageFile,
    profileImagePreviewUrl,
    extractedCandidate: draft.extractedCandidate,
    extractedCandidateId: draft.extractedCandidateId,
    extractedCandidateStatus: draft.extractedCandidateStatus,
    extractError: null,
    fetchResponseExtras: draft.fetchResponseExtras,
    openaiCostingId: draft.openaiCostingId ?? null,
    lastSavedPayloadFingerprint: draft.lastSavedPayloadFingerprint,
  }
}

/** Restore Add candidates form state from pending navigation payload. */
export function pendingStateToCandidateDraft(
  pending: PendingCandidateFromAddState,
): {
  candidates: RestoredCandidateDraft[]
  activeCandidate: number
  evaluateJobId: string
  evaluateJobTitle: string
  evaluateJobClient: string
  evaluateJobDescription: string
} {
  const synced = syncPendingIntoBatch(pending)
  const items =
    synced.batch && synced.batch.length > 0
      ? synced.batch
      : [
          {
            draft: synced.draft,
            resumeFile: synced.resumeFile,
            profileImageFile: synced.profileImageFile,
            evaluateJobId: synced.evaluateJobId,
            evaluateJobTitle: synced.evaluateJobTitle,
            evaluateJobClient: synced.evaluateJobClient,
            evaluateJobDescription: synced.evaluateJobDescription,
            generate_IQ: synced.generate_IQ,
          },
        ]
  const activeCandidate = Math.min(
    Math.max(0, synced.batchIndex ?? 0),
    items.length - 1,
  )
  const active = items[activeCandidate]!
  return {
    candidates: items.map(batchItemToRestoredDraft),
    activeCandidate,
    evaluateJobId: active.evaluateJobId,
    evaluateJobTitle: active.evaluateJobTitle,
    evaluateJobClient: active.evaluateJobClient ?? '',
    evaluateJobDescription: active.evaluateJobDescription ?? '',
  }
}

function formDraftToAddCandidateFormDraft(draft: {
  firstName: string
  lastName: string
  emails: string[]
  phone: string
  address: string
  linkedIn: string
  tags: string
  locations: string
  rating: number
  extractedCandidate: ExtractedCandidateData
  extractedCandidateId?: number | null
  extractedCandidateStatus?: string
  fetchResponseExtras?: AddCandidateDraftExtras
  openaiCostingId?: number | null
  lastSavedPayloadFingerprint?: string | null
}): AddCandidateFormDraft {
  return {
    firstName: draft.firstName,
    lastName: draft.lastName,
    emails: draft.emails,
    phone: draft.phone,
    address: draft.address,
    linkedIn: draft.linkedIn,
    tags: draft.tags,
    locations: draft.locations,
    rating: draft.rating,
    extractedCandidate: draft.extractedCandidate,
    extractedCandidateId: draft.extractedCandidateId ?? null,
    extractedCandidateStatus: draft.extractedCandidateStatus ?? 'inbox',
    fetchResponseExtras: draft.fetchResponseExtras ?? null,
    openaiCostingId: draft.openaiCostingId ?? null,
    lastSavedPayloadFingerprint: draft.lastSavedPayloadFingerprint ?? null,
  }
}

export function buildPendingStateFromDraft(
  draft: {
    firstName: string
    lastName: string
    emails: string[]
    phone: string
    address: string
    linkedIn: string
    tags: string
    locations: string
    rating: number
    extractedCandidate?: ExtractedCandidateData | null
    extractedCandidateId?: number | null
    extractedCandidateStatus?: string
    fetchResponseExtras?: AddCandidateDraftExtras
    lastSavedPayloadFingerprint?: string | null
    profileImageFile?: File | null
    resumeFile?: File | null
    role?: string
    roleId?: string
  },
  resumeFile: File | null,
  job: {
    evaluateJobId: string
    evaluateJobTitle: string
    evaluateJobClient?: string
    evaluateJobDescription?: string
  },
  returnTo?: AddCandidateReturnTo,
  options?: { generate_IQ?: boolean | null },
): PendingCandidateFromAddState | null {
  if (!draft.extractedCandidate) return null
  const formDraft = formDraftToAddCandidateFormDraft({
    ...draft,
    extractedCandidate: draft.extractedCandidate,
  })
  return {
    fromAddCandidates: true,
    draft: formDraft,
    evaluateJobId: job.evaluateJobId,
    evaluateJobTitle: job.evaluateJobTitle,
    evaluateJobClient: job.evaluateJobClient,
    evaluateJobDescription: job.evaluateJobDescription,
    resumeFile,
    profileImageFile: draft.profileImageFile ?? null,
    returnTo,
    generate_IQ: options?.generate_IQ ?? null,
  }
}

type BuildBatchCandidateInput = {
  firstName: string
  lastName: string
  emails: string[]
  phone: string
  address: string
  linkedIn: string
  tags: string
  locations: string
  rating: number
  extractedCandidate?: ExtractedCandidateData | null
  extractedCandidateId?: number | null
  extractedCandidateStatus?: string
  fetchResponseExtras?: AddCandidateDraftExtras
  openaiCostingId?: number | null
  lastSavedPayloadFingerprint?: string | null
  profileImageFile?: File | null
  resumeFile?: File | null
  role?: string
  roleId?: string
}

/**
 * Build pending state for Next → details, including every extracted candidate for pagination.
 * `activeIndex` is the form index of the candidate the user clicked Next on.
 */
export function buildPendingBatchFromCandidates(
  candidates: BuildBatchCandidateInput[],
  activeIndex: number,
  sharedJob: {
    evaluateJobId: string
    evaluateJobTitle: string
    evaluateJobClient?: string
    evaluateJobDescription?: string
  },
  returnTo?: AddCandidateReturnTo,
  options?: { generate_IQ?: boolean | null },
): PendingCandidateFromAddState | null {
  const batch: PendingCandidateBatchItem[] = []
  let activeBatchIndex = 0

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i]!
    if (!c.extractedCandidate) continue
    const jobId = (c.roleId || sharedJob.evaluateJobId).trim()
    const jobTitle = (c.role || sharedJob.evaluateJobTitle).trim()
    const formDraft = formDraftToAddCandidateFormDraft({
      ...c,
      extractedCandidate: c.extractedCandidate,
    })
    const item: PendingCandidateBatchItem = {
      draft: formDraft,
      resumeFile: c.resumeFile ?? null,
      profileImageFile: c.profileImageFile ?? null,
      evaluateJobId: jobId || sharedJob.evaluateJobId,
      evaluateJobTitle: jobTitle || sharedJob.evaluateJobTitle,
      evaluateJobClient: sharedJob.evaluateJobClient,
      evaluateJobDescription: sharedJob.evaluateJobDescription,
      generate_IQ: i === activeIndex ? (options?.generate_IQ ?? null) : null,
      ratingBaseline:
        typeof formDraft.extractedCandidate.ratingDisplay === 'number'
          ? formDraft.extractedCandidate.ratingDisplay
          : formDraft.rating,
    }
    if (i === activeIndex) {
      activeBatchIndex = batch.length
    }
    batch.push(item)
  }

  if (batch.length === 0) return null

  const active = batch[activeBatchIndex]!
  return applyBatchItemToPending(
    {
      fromAddCandidates: true,
      draft: active.draft,
      evaluateJobId: active.evaluateJobId,
      evaluateJobTitle: active.evaluateJobTitle,
      evaluateJobClient: active.evaluateJobClient,
      evaluateJobDescription: active.evaluateJobDescription,
      resumeFile: active.resumeFile,
      profileImageFile: active.profileImageFile,
      returnTo,
      generate_IQ: active.generate_IQ ?? null,
      batch,
      batchIndex: activeBatchIndex,
    },
    active,
    activeBatchIndex,
  )
}
