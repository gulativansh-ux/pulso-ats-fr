import {
  Camera,
  ChevronRight,
  CloudUpload,
  Linkedin,
  Search,
  Sparkles,
  Star,
  X,
  User,
  UserPlus,
} from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiFormData, apiJson } from '../api/client'
import { LOCATION_SELECT_OPTIONS } from '../data/locationOptions'
import { useAuth } from '../auth/AuthContext'
import { toBackendCreatedByType, type UserRole } from '../auth/types'
import type { ExtractedCandidateData } from '../components/CandidateProfilePanel'
import {
  buildPendingBatchFromCandidates,
  pendingStateToCandidateDraft,
  toExtractedCandidateDataFromApi,
  type PendingCandidateFromAddState,
} from './addCandidateSave'
import { buildCandidateDetailsPath } from './candidateDetailApi'
import { RATING_STAR_COLORS } from './ratingStars'
import type { CandidateLanguageApiItem } from './candidateLanguage'
import { CookieExpiredModal } from './CookieExpiredModal'
import { useLinkedInCookie } from './LinkedInCookieContext'
import { JobsDropdown } from '../components/JobsDropdown'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'
import { cn } from '../ui/cn'
import { useToast } from '../ui/Toast'
import { CandidateAvatarImg } from './CandidateAvatarImg'
import {
  pickCandidateProfileImageUrl,
  uploadCandidateProfileImage,
  validateCandidateProfileImageFile,
} from './candidateProfileImage'
import { normalizePipelineStageId } from './pipelineStage'
type CandidateDraft = {
  firstName: string
  lastName: string
  emails: string[]
  phone: string
  address: string
  role: string
  roleId: string
  locations: string
  linkedIn: string
  /** Right sidebar: single LinkedIn URL for AI scrape (for now) */
  linkedinImportInput: string
  tags: string
  /** 0–5, supports decimals (e.g. 3.5) from API */
  rating: number
  comment: string
  /** Per-candidate resume file (client-side only) */
  resumeFile?: File | null
  /** Pending profile photo upload (JPEG/PNG, max 5 MB) */
  profileImageFile?: File | null
  /** Local preview blob URL for profileImageFile */
  profileImagePreviewUrl?: string | null
  /** Per-candidate extracted data (from AI) */
  extractedCandidate?: ExtractedCandidateData | null
  extractedCandidateId?: number | null
  extractedCandidateStatus?: string
  extractError?: string | null
  /** Social / country from last fetch (for save payload) */
  fetchResponseExtras?: {
    github?: string | null
    instagram?: string | null
    x?: string | null
    location_country?: string
    profile_image_url?: string | null
    linkedin_profile_image_url?: string | null
  } | null
  /** From fetch-candidate-data (auto_save=false); sent back on save-candidate-data */
  openaiCostingId?: number | null
  /** Fingerprint of last successful POST /candidates/save-candidate-data (hide Save when matches current) */
  lastSavedPayloadFingerprint?: string | null
}

type CandidateVideoItem = {
  id: number
  candidate_id: number
  user_uuid: string
  bucket_name: string
  object_path: string
  filename: string
  mime_type: string
  size_bytes: number
  view_url: string
  created_at: string
}

type FetchCandidateDataResponse = {
  candidate_id?: number
  openai_costing_id?: number | null
  candidate_status?: string
  name?: string
  email?: string
  emails?: string[]
  phone?: string
  /** e.g. "4/5", "3.5", 4 */
  rating?: string | number
  linkedin?: string
  profile_image_url?: string | null
  linkedin_profile_image_url?: string | null
  github?: string | null
  instagram?: string | null
  x?: string | null
  address?: string
  /** Country from resume / parser (e.g. "Pakistan") */
  location_country?: string
  seniority?: string
  salary_expectation?: number | string | null
  language?: CandidateLanguageApiItem[]
  /** Primary tags from parser */
  candidate_tags?: string[]
  /** Some APIs use `tags` instead */
  tags?: string[] | string
  /** Single location string */
  location?: string
  candidate_location?: string
  preferred_location?: string
  /** Multiple locations from parser */
  locations?: string[]
  resume_url?: string
  videos?: CandidateVideoItem[]
  summary?: string
  evaluation?: string
  interview_questions?: unknown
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

/** Parse API rating to 0–5 scale (supports "4/5", floats, integers). */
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

/** Comma-separated for form; combines arrays + string fields + location_country from API */
function normalizeLocationStringFromResponse(res: FetchCandidateDataResponse): string {
  if (res.locations?.length) {
    const joined = res.locations
      .map((s) => String(s).trim())
      .filter(Boolean)
      .join(', ')
    const country = res.location_country?.trim()
    if (country && !joined.toLowerCase().includes(country.toLowerCase())) {
      return `${joined}, ${country}`
    }
    return joined
  }
  const primary =
    res.location?.trim() ||
    res.candidate_location?.trim() ||
    res.preferred_location?.trim() ||
    ''
  const country = res.location_country?.trim() ?? ''
  if (primary && country) {
    if (primary.toLowerCase().includes(country.toLowerCase())) return primary
    return `${primary}, ${country}`
  }
  if (primary) return primary
  return country
}

/** Sidebar import first, else main form — at most one URL for scrape API. */
function collectLinkedInProfileUrlsForExtract(d: Pick<CandidateDraft, 'linkedIn' | 'linkedinImportInput'>): string[] {
  const fromBulk = parseLinkedInProfileUrls(d.linkedinImportInput.trim())
  if (fromBulk.length > 0) return [fromBulk[0]!]
  const fromMain = parseLinkedInProfileUrls(d.linkedIn.trim())
  if (fromMain.length > 0) return [fromMain[0]!]
  return []
}

/** Parse all LinkedIn-looking tokens (for “multiple pasted” hints only). */
function parseLinkedInProfileUrls(raw: string): string[] {
  const parts = raw
    .split(/[,;\n\r]+|\s{2,}/)
    .map((s) => s.trim())
    .filter(Boolean)
  const seen = new Set<string>()
  const out: string[] = []
  for (const p of parts) {
    const lower = p.toLowerCase()
    if (!lower.includes('linkedin')) continue
    const key = lower.replace(/^https?:\/\//, '').replace(/^www\./, '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

function revokeProfileImagePreview(url: string | null | undefined) {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
}

function resolveDraftProfileImageDisplayUrl(d: CandidateDraft): string | undefined {
  if (d.profileImagePreviewUrl) return d.profileImagePreviewUrl
  return pickCandidateProfileImageUrl(d.fetchResponseExtras ?? {})
}

function formatQueueSubmittedAt(date: Date): string {
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

const QUEUE_EXTRACT_TOAST = {
  title: 'Added to processing queue',
  getDescription: () =>
    `Your candidate is queued for extraction. Once processing finishes, they will appear on the board.\n${formatQueueSubmittedAt(new Date())}`,
  duration: 10000,
} as const

/** Multipart fields for `POST /candidates/fetch-candidate-data` (PDF upload — not the JSON queue route). */
function appendResumeFetchCandidateFormData(
  formData: FormData,
  params: {
    jobTitle: string
    jobId: string
    file: File
    fetchCandidateImage: boolean
    user?: { id: string; role: UserRole } | null
  },
) {
  formData.append('job_title', params.jobTitle)
  formData.append('job_id', params.jobId)
  formData.append('product', 'product')
  formData.append('auto_save', 'false')
  formData.append('fetch_candidate_image', params.fetchCandidateImage ? 'true' : 'false')
  if (params.user?.id) formData.append('created_by_id', params.user.id)
  if (params.user?.role) {
    formData.append('created_by_type', toBackendCreatedByType(params.user.role))
  }
  formData.append('file', params.file, params.file.name)
}

type FetchCandidateQueueAuth = { id: string; role: UserRole }

function buildFetchCandidateQueueBody(params: {
  jobTitle: string
  jobId: number
  user: FetchCandidateQueueAuth
  fetchCandidateImage: boolean
  linkedinPayloadJson: Record<string, unknown>
}) {
  return {
    job_title: params.jobTitle,
    job_id: params.jobId,
    source: 'fe',
    created_by_id: params.user.id,
    created_by_type: toBackendCreatedByType(params.user.role),
    fetch_candidate_image: params.fetchCandidateImage,
    linkedin_payload_json: params.linkedinPayloadJson,
  }
}

function buildScrapeProfilesQueueBody(params: {
  jobTitle: string
  jobId: number
  linkedInProfileUrls: string[]
  user: FetchCandidateQueueAuth
}) {
  return {
    call_from_fe: true,
    created_by_type: toBackendCreatedByType(params.user.role),
    created_by_id: params.user.id,
    job_title: params.jobTitle,
    job_id: params.jobId,
    linkedin_profile_urls: params.linkedInProfileUrls,
    max_wait_seconds: SCRAPE_PROFILES_MAX_WAIT_SECONDS,
  }
}

function buildResumeFetchCandidateQueueBody(params: {
  jobTitle: string
  jobId: number
  user: FetchCandidateQueueAuth
}) {
  return {
    job_title: params.jobTitle,
    job_id: params.jobId,
    source: 'fe',
    auto_save: true,
    created_by_id: params.user.id,
    created_by_type: toBackendCreatedByType(params.user.role),
    fetch_candidate_image: true,
  }
}

async function enqueueFetchCandidateExtract(params: {
  body: ReturnType<typeof buildFetchCandidateQueueBody> | ReturnType<typeof buildResumeFetchCandidateQueueBody>
  file?: File | null
}): Promise<void> {
  if (params.file) {
    const formData = new FormData()
    formData.append('file', params.file, params.file.name)
    formData.append('payload', JSON.stringify(params.body))
    await apiFormData<FetchCandidateDataResponse>('/candidates/fetch-candidate-data/queue', formData)
    return
  }
  await apiJson<FetchCandidateDataResponse>('/candidates/fetch-candidate-data/queue', {
    method: 'POST',
    body: JSON.stringify(params.body),
  })
}

async function enqueueScrapeProfiles(body: ReturnType<typeof buildScrapeProfilesQueueBody>): Promise<void> {
  await apiJson('/sourcing/scrape-profiles/queue', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

const SCRAPE_PROFILES_MAX_WAIT_SECONDS = 900

function applyExtractFetchResponse(
  res: FetchCandidateDataResponse,
  activeCandidate: number,
  evaluateJobId: string,
  evaluateJobTitle: string,
  setCandidates: Dispatch<SetStateAction<CandidateDraft[]>>,
) {
  const data = toExtractedCandidateDataFromApi(res)
  const tagList = normalizeTagsFromResponse(res)
  const locStr = normalizeLocationStringFromResponse(res)
  const emailList = normalizeEmailsFromResponse(res)
  const ratingVal = parseRatingFromApi(res.rating)
  setCandidates((prev) => {
    const next = [...prev]
    const idx = Math.min(activeCandidate, next.length - 1)
    const cur = next[idx] ?? next[0]
    const tagsStr = tagList.length > 0 ? tagList.join(', ') : cur.tags
    next[idx] = {
      ...cur,
      extractedCandidate: data,
      extractedCandidateId: res.candidate_id ?? null,
      extractedCandidateStatus: normalizePipelineStageId(
        res.candidate_status ?? 'inbox',
      ),
      fetchResponseExtras: {
        github: res.github ?? null,
        instagram: res.instagram ?? null,
        x: res.x ?? null,
        location_country: res.location_country,
        profile_image_url: res.profile_image_url ?? null,
        linkedin_profile_image_url: res.linkedin_profile_image_url ?? null,
      },
      openaiCostingId: res.openai_costing_id ?? null,
      lastSavedPayloadFingerprint: null,
      extractError: null,
      firstName: data.name.split(/\s+/)[0] ?? cur.firstName,
      lastName: data.name.split(/\s+/).slice(1).join(' ') || cur.lastName,
      emails: emailList.length > 0 ? emailList : [''],
      phone: data.phone || cur.phone,
      address: data.address !== 'Empty' ? data.address : cur.address,
      linkedIn: data.linkedIn || cur.linkedIn,
      tags: tagsStr,
      locations: locStr || cur.locations,
      rating: ratingVal > 0 ? ratingVal : cur.rating,
      role: evaluateJobTitle,
      roleId: evaluateJobId,
    }
    return next
  })
}

const TAGS = ['Sourced', 'Referral', 'Active', 'Passive']

function EmailChipsField({
  emails,
  onEmailsChange,
}: {
  emails: string[]
  onEmailsChange: (next: string[]) => void
}) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const list = emails.length > 0 ? emails : ['']
  const useChips = list.length > 1

  if (!useChips) {
    return (
      <div className="flex flex-col gap-2">
        <Input
          type="email"
          value={list[0] ?? ''}
          onChange={(e) => onEmailsChange([e.target.value])}
          placeholder="Email"
        />
        <button
          type="button"
          className="add-candidates__link"
          onClick={() => onEmailsChange([list[0] ?? '', ''])}
        >
          + Add another email
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {list.map((em, i) =>
          editingIndex === i ? (
            <Input
              key={i}
              autoFocus
              type="email"
              className="max-w-[260px]"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={() => {
                const next = [...list]
                next[i] = editValue.trim()
                onEmailsChange(next.length ? next : [''])
                setEditingIndex(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                if (e.key === 'Escape') setEditingIndex(null)
              }}
            />
          ) : (
            <span key={i} className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setEditingIndex(i)
                  setEditValue(em)
                }}
                className={cn(
                  'rounded-full border px-3 py-1 text-left text-sm transition',
                  em
                    ? 'border-[var(--border-strong)] bg-[var(--bg-4)] text-[var(--text-primary)] hover:bg-[var(--bg-3)]'
                    : 'border-dashed border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-3)]',
                )}
              >
                {em || 'Add email'}
              </button>
              {list.length > 1 ? (
                <button
                  type="button"
                  className="rounded p-0.5 text-lg leading-none text-[var(--text-muted)] hover:bg-[var(--bg-4)] hover:text-[var(--text-primary)]"
                  aria-label="Remove email"
                  onClick={() => {
                    const next = list.filter((_, j) => j !== i)
                    onEmailsChange(next.length ? next : [''])
                  }}
                >
                  ×
                </button>
              ) : null}
            </span>
          ),
        )}
      </div>
      <button
        type="button"
        className="add-candidates__link"
        onClick={() => onEmailsChange([...list, ''])}
      >
        + Add email
      </button>
    </div>
  )
}

function FractionalStarRating({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = Math.min(1, Math.max(0, value - (star - 1)))
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              className="relative h-6 w-6 shrink-0 cursor-pointer"
              title={`Set to ${star} star${star > 1 ? 's' : ''}`}
            >
              <Star className="pointer-events-none absolute inset-0 h-6 w-6 rating-star-empty" fill="none" stroke="currentColor" strokeWidth={1.25} />
              <div
                className="pointer-events-none absolute left-0 top-0 h-full overflow-hidden"
                style={{ width: `${fill * 100}%` }}
              >
                <Star
                  className="h-6 w-6"
                  strokeWidth={1.25}
                  style={{
                    fill: RATING_STAR_COLORS.default,
                    color: RATING_STAR_COLORS.default,
                  }}
                />
              </div>
            </button>
          )
        })}
      </div>
      {value > 0 ? (
        <span className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
          {value % 1 === 0 ? String(value) : value.toFixed(1)} / 5
        </span>
      ) : null}
    </div>
  )
}

export type AddCandidatesPrefillState = {
  jobId: string
  jobTitle: string
  jobClient?: string
  jobDescription?: string
}

type AddCandidatesPageProps = {
  embedded?: boolean
  initialPrefill?: AddCandidatesPrefillState | null
  /** Restore form when returning from candidate details (close in header). */
  restorePending?: PendingCandidateFromAddState | null
  onRequestClose?: () => void
  onCandidateSaved?: () => void
}

function isPrefillState(s: unknown): s is AddCandidatesPrefillState {
  return (
    typeof s === 'object' &&
    s != null &&
    'jobId' in s &&
    typeof (s as AddCandidatesPrefillState).jobId === 'string' &&
    (s as AddCandidatesPrefillState).jobId.length > 0
  )
}

function Field({ label, right, children }: { label: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="form-field-label">{label}</label>
        {right}
      </div>
      {children}
    </div>
  )
}

export function AddCandidatesPage({
  embedded = false,
  initialPrefill = null,
  restorePending = null,
  onRequestClose,
}: AddCandidatesPageProps = {}) {
  const { user } = useAuth()
  const {
    expired: linkedinCookieExpired,
    message: linkedinCookieMessage,
    ensureChecked: ensureLinkedInCookieChecked,
  } = useLinkedInCookie()
  const [cookieExpiredModalOpen, setCookieExpiredModalOpen] = useState(false)
  const [generateIqModalOpen, setGenerateIqModalOpen] = useState(false)
  const [pendingGenerateIq, setPendingGenerateIq] = useState<boolean | null>(
    () => restorePending?.generate_IQ ?? null,
  )
  const [ratingBaseline, setRatingBaseline] = useState(() => {
    const fromRestore = restorePending?.draft.rating
    if (typeof fromRestore === 'number' && Number.isFinite(fromRestore)) {
      return fromRestore
    }
    const fromExtract = restorePending?.draft.extractedCandidate.ratingDisplay
    if (typeof fromExtract === 'number' && Number.isFinite(fromExtract)) {
      return fromExtract
    }
    return 0
  })
  const { push: pushToast } = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const prefill: AddCandidatesPrefillState | null = embedded
    ? initialPrefill
    : isPrefillState(location.state)
      ? location.state
      : null

  const restored = restorePending ? pendingStateToCandidateDraft(restorePending) : null

  const [activeCandidate, setActiveCandidate] = useState(
    () => restored?.activeCandidate ?? 0,
  )
  const [candidates, setCandidates] = useState<CandidateDraft[]>(
    () =>
      restored?.candidates ?? [
        {
          firstName: '',
          lastName: '',
          emails: [''],
          phone: '',
          address: '',
          role: prefill?.jobTitle ?? '',
          roleId: prefill?.jobId ?? '',
          locations: '',
          linkedIn: '',
          linkedinImportInput: '',
          tags: '',
          rating: 0,
          comment: '',
          resumeFile: null,
          extractedCandidate: null,
          extractedCandidateId: null,
          extractedCandidateStatus: 'inbox',
          extractError: null,
          fetchResponseExtras: null,
          openaiCostingId: null,
          lastSavedPayloadFingerprint: null,
        },
      ],
  )
  const [resumeDropActive, setResumeDropActive] = useState(false)
  /** Right sidebar: switch between resume upload vs LinkedIn URL import */
  const [importSourceTab, setImportSourceTab] = useState<'upload' | 'linkedin'>('upload')
  const [evaluateJobId, setEvaluateJobId] = useState(
    restored?.evaluateJobId ?? prefill?.jobId ?? '',
  )
  const [evaluateJobTitle, setEvaluateJobTitle] = useState(
    restored?.evaluateJobTitle ?? prefill?.jobTitle ?? '',
  )
  const [evaluateJobClient, setEvaluateJobClient] = useState(
    restored?.evaluateJobClient ?? prefill?.jobClient ?? '',
  )
  const [extracting, setExtracting] = useState(false)
  const [evaluateJobDescription, setEvaluateJobDescription] = useState(
    restored?.evaluateJobDescription ?? prefill?.jobDescription ?? '',
  )
  const [profileImageError, setProfileImageError] = useState<string | null>(null)
  const [profileImageUploading, setProfileImageUploading] = useState(false)
  /** Resume extract: fetch profile image (default off). */
  const [fetchCandidatePhoto, setFetchCandidatePhoto] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const profileImageInputRef = useRef<HTMLInputElement>(null)
  const prefillRef = useRef(prefill)
  prefillRef.current = prefill
  const closePage = useCallback(() => {
    if (onRequestClose) {
      onRequestClose()
      return
    }
    navigate('/candidates')
  }, [navigate, onRequestClose])

  const draft = candidates[activeCandidate] ?? candidates[0]
  const resumeFile = draft?.resumeFile ?? null
  const extractedCandidate = draft?.extractedCandidate ?? null
  const extractedCandidateId = draft?.extractedCandidateId ?? null
  const extractError = draft?.extractError ?? null
  const extractedCandidateCount = useMemo(
    () => candidates.filter((c) => Boolean(c.extractedCandidate)).length,
    [candidates],
  )
  const setDraft = useCallback(
    (updater: (d: CandidateDraft) => CandidateDraft) => {
      setCandidates((prev) => {
        const next = [...prev]
        const idx = Math.min(activeCandidate, next.length - 1)
        next[idx] = updater(next[idx] ?? next[0])
        return next
      })
    },
    [activeCandidate],
  )

  const addAnother = () => {
    setCandidates((prev) => {
      const next = [
        ...prev,
        {
          firstName: '',
          lastName: '',
          emails: [''],
          phone: '',
          address: '',
          // Keep the same job context so the AI sidebar doesn't feel like it "reset".
          role: evaluateJobTitle ?? '',
          roleId: evaluateJobId ?? '',
          locations: '',
          linkedIn: '',
          linkedinImportInput: '',
          tags: '',
          rating: 0,
          comment: '',
          resumeFile: null,
          extractedCandidate: null,
          extractedCandidateId: null,
          extractedCandidateStatus: 'inbox',
          extractError: null,
          fetchResponseExtras: null,
          openaiCostingId: null,
          lastSavedPayloadFingerprint: null,
        },
      ]
      setActiveCandidate(next.length - 1)
      return next
    })
  }

  const handleResumeDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setResumeDropActive(false)
    const file = e.dataTransfer.files[0]
    if (file && (file.type === 'application/pdf' || file.name.endsWith('.pdf') || file.type.includes('document'))) {
      setImportSourceTab('upload')
      setFetchCandidatePhoto(false)
      setDraft((d) => ({ ...d, resumeFile: file }))
    }
  }, [setDraft])

  const handleResumeBrowseSelect = useCallback(
    (file: File) => {
      setImportSourceTab('upload')
      setFetchCandidatePhoto(false)
      setDraft((d) => ({ ...d, resumeFile: file }))
    },
    [setDraft],
  )

  const applyProfileImageUploadResponse = useCallback(
    (profileImageUrl: string) => {
      setDraft((d) => {
        revokeProfileImagePreview(d.profileImagePreviewUrl)
        return {
          ...d,
          profileImageFile: null,
          profileImagePreviewUrl: null,
          fetchResponseExtras: {
            ...(d.fetchResponseExtras ?? {
              github: null,
              instagram: null,
              x: null,
            }),
            profile_image_url: profileImageUrl,
          },
        }
      })
    },
    [setDraft],
  )

  const uploadPendingProfileImage = useCallback(
    async (candidateId: number, file: File) => {
      if (!user?.id) throw new Error('You must be signed in to upload a profile photo.')
      setProfileImageUploading(true)
      setProfileImageError(null)
      try {
        const res = await uploadCandidateProfileImage(candidateId, user.id, file)
        applyProfileImageUploadResponse(res.profile_image_url)
      } finally {
        setProfileImageUploading(false)
      }
    },
    [user?.id, applyProfileImageUploadResponse],
  )

  const handleProfileImageSelect = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      const validationError = validateCandidateProfileImageFile(file)
      if (validationError) {
        setProfileImageError(validationError)
        return
      }
      setProfileImageError(null)
      try {
        if (extractedCandidateId != null && user?.id) {
          await uploadPendingProfileImage(extractedCandidateId, file)
          return
        }
        setDraft((d) => {
          revokeProfileImagePreview(d.profileImagePreviewUrl)
          return {
            ...d,
            profileImageFile: file,
            profileImagePreviewUrl: URL.createObjectURL(file),
          }
        })
      } catch (e: unknown) {
        const msg =
          e && typeof e === 'object' && 'message' in e
            ? String((e as { message: string }).message)
            : 'Failed to upload profile photo'
        setProfileImageError(msg)
      }
    },
    [extractedCandidateId, user?.id, uploadPendingProfileImage, setDraft],
  )

  const profileImageDisplayUrl = useMemo(
    () => resolveDraftProfileImageDisplayUrl(draft),
    [draft],
  )

  /** Show Next footer after AI extract — save happens on candidate details. */
  const showProfileNextCta = Boolean(extractedCandidate)

  useEffect(() => {
    setProfileImageError(null)
  }, [activeCandidate])

  const candidatesRef = useRef(candidates)
  candidatesRef.current = candidates
  useEffect(() => {
    return () => {
      for (const c of candidatesRef.current) {
        revokeProfileImagePreview(c.profileImagePreviewUrl)
      }
    }
  }, [])

  useEffect(() => {
    if (!evaluateJobId) {
      setEvaluateJobDescription('')
      return
    }
    const fetchJobDescription = async () => {
      try {
        const res = await apiJson<{ job_description?: string }>(`/jobs/${evaluateJobId}`)
        if (res?.job_description) setEvaluateJobDescription(res.job_description)
      } catch {
        // Job detail endpoint may not exist or job_description not returned; keep existing value
      }
    }
    fetchJobDescription()
  }, [evaluateJobId])

  const linkedInImportParsedAll = useMemo(
    () => parseLinkedInProfileUrls(draft.linkedinImportInput.trim()),
    [draft.linkedinImportInput],
  )
  const linkedInProfileUrlsParsed = useMemo(
    () => collectLinkedInProfileUrlsForExtract(draft),
    [draft.linkedIn, draft.linkedinImportInput],
  )
  const canRunExtract = Boolean(resumeFile) || linkedInProfileUrlsParsed.length > 0

  const handleExtractWithAI = useCallback(async () => {
    if (!evaluateJobId || !evaluateJobTitle || !canRunExtract) return
    const jobIdNum = parseInt(evaluateJobId, 10)
    if (!Number.isFinite(jobIdNum)) {
      setDraft((d) => ({ ...d, extractError: 'Invalid job' }))
      return
    }

    const useResume = Boolean(resumeFile)
    const effectiveFetchPhoto =
      useResume && fetchCandidatePhoto && linkedinCookieExpired !== true
    const queueResumeExtract = effectiveFetchPhoto
    if (useResume && fetchCandidatePhoto && linkedinCookieExpired === true) {
      setFetchCandidatePhoto(false)
    }
    if (queueResumeExtract && (!user?.id || !user?.role)) {
      setDraft((d) => ({
        ...d,
        extractError: 'You must be signed in to queue resume extraction.',
      }))
      return
    }
    const useLinkedInScrape = !useResume && linkedInProfileUrlsParsed.length > 0
    let linkedInScrapeAuth: { id: string; role: UserRole } | null = null
    if (useLinkedInScrape) {
      if (!user?.id || !user?.role) {
        setDraft((d) => ({
          ...d,
          extractError: 'You must be signed in to import a profile from LinkedIn.',
        }))
        return
      }
      try {
        const cookieStatus = await ensureLinkedInCookieChecked()
        if (cookieStatus.expired) {
          setCookieExpiredModalOpen(true)
          setDraft((d) => ({
            ...d,
            extractError:
              cookieStatus.message?.trim() ||
              'LinkedIn cookie expired. Update it from the extension to import profiles.',
          }))
          return
        }
      } catch (err: unknown) {
        setDraft((d) => ({
          ...d,
          extractError:
            err instanceof Error
              ? err.message
              : 'Failed to validate LinkedIn cookie',
        }))
        return
      }
      linkedInScrapeAuth = { id: user.id, role: user.role as UserRole }
    }

    setExtracting(true)
    setDraft((d) => ({
      ...d,
      extractError: null,
      extractedCandidate: null,
      extractedCandidateId: null,
      fetchResponseExtras: null,
      openaiCostingId: null,
      lastSavedPayloadFingerprint: null,
    }))
    try {
      let res: FetchCandidateDataResponse
      if (useResume) {
        if (queueResumeExtract) {
          await enqueueFetchCandidateExtract({
            file: resumeFile!,
            body: buildResumeFetchCandidateQueueBody({
              jobTitle: evaluateJobTitle,
              jobId: jobIdNum,
              user: { id: user!.id, role: user!.role as UserRole },
            }),
          })
          pushToast({
            title: QUEUE_EXTRACT_TOAST.title,
            description: QUEUE_EXTRACT_TOAST.getDescription(),
            duration: QUEUE_EXTRACT_TOAST.duration,
          })
          closePage()
          return
        }
        const formData = new FormData()
        appendResumeFetchCandidateFormData(formData, {
          jobTitle: evaluateJobTitle,
          jobId: evaluateJobId,
          file: resumeFile!,
          fetchCandidateImage: effectiveFetchPhoto,
          user: user?.id && user?.role ? { id: user.id, role: user.role as UserRole } : null,
        })
        res = await apiFormData<FetchCandidateDataResponse>(
          '/candidates/fetch-candidate-data',
          formData,
        )
      } else {
        if (!linkedInScrapeAuth) {
          setDraft((d) => ({
            ...d,
            extractError: 'You must be signed in to import a profile from LinkedIn.',
          }))
          return
        }
        await enqueueScrapeProfiles(
          buildScrapeProfilesQueueBody({
            jobTitle: evaluateJobTitle,
            jobId: jobIdNum,
            linkedInProfileUrls: linkedInProfileUrlsParsed,
            user: linkedInScrapeAuth,
          }),
        )
        pushToast({
          title: QUEUE_EXTRACT_TOAST.title,
          description: QUEUE_EXTRACT_TOAST.getDescription(),
          duration: QUEUE_EXTRACT_TOAST.duration,
        })
        closePage()
        return
      }
      applyExtractFetchResponse(res, activeCandidate, evaluateJobId, evaluateJobTitle, setCandidates)
      const extractedRating = parseRatingFromApi(res.rating)
      if (extractedRating > 0) {
        setRatingBaseline(extractedRating)
        setPendingGenerateIq(null)
        setGenerateIqModalOpen(false)
      }
    } catch (err: any) {
      setDraft((d) => ({ ...d, extractError: err?.message ?? 'Failed to extract candidate data' }))
    } finally {
      setExtracting(false)
    }
  }, [
    resumeFile,
    fetchCandidatePhoto,
    linkedinCookieExpired,
    evaluateJobId,
    evaluateJobTitle,
    user?.id,
    user?.role,
    activeCandidate,
    canRunExtract,
    linkedInProfileUrlsParsed,
    ensureLinkedInCookieChecked,
    setDraft,
    setCandidates,
    closePage,
    pushToast,
  ])

  const openProfileFromExtract = useCallback(() => {
    if (!extractedCandidate) return
    const returnTo = embedded
      ? {
          pathname: location.pathname,
          ...(prefill?.jobId && prefill?.jobTitle
            ? {
                kanbanJob: {
                  job_id: prefill.jobId,
                  job_title: prefill.jobTitle,
                  ...(prefill.jobClient ? { client: prefill.jobClient } : {}),
                  ...(prefill.jobDescription
                    ? { job_description: prefill.jobDescription }
                    : {}),
                },
              }
            : {}),
        }
      : undefined
    const pendingState = buildPendingBatchFromCandidates(
      candidates,
      activeCandidate,
      {
        evaluateJobId,
        evaluateJobTitle,
        evaluateJobClient,
        evaluateJobDescription,
      },
      returnTo,
      { generate_IQ: pendingGenerateIq },
    )
    if (!pendingState) return
    const pathId =
      pendingState.draft.extractedCandidateId ?? extractedCandidateId ?? 'new'
    if (embedded) {
      onRequestClose?.()
    }
    navigate(
      buildCandidateDetailsPath(pathId, {
        jobId: pendingState.evaluateJobId || evaluateJobId || undefined,
      }),
      { state: pendingState },
    )
  }, [
    candidates,
    activeCandidate,
    extractedCandidate,
    extractedCandidateId,
    evaluateJobId,
    evaluateJobTitle,
    evaluateJobClient,
    evaluateJobDescription,
    embedded,
    prefill,
    location.pathname,
    navigate,
    onRequestClose,
    pendingGenerateIq,
  ])

  const handleRatingChange = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(5, next))
      const normalized = Number(clamped.toFixed(1))
      setDraft((d) => ({ ...d, rating: normalized }))
      const changed =
        Number(normalized.toFixed(1)) !== Number(ratingBaseline.toFixed(1))
      if (changed && pendingGenerateIq == null) {
        setGenerateIqModalOpen(true)
      }
    },
    [pendingGenerateIq, ratingBaseline],
  )

  return (
    <div
      className={cn(
        'flex min-h-0 w-full flex-1 flex-col',
        embedded ? 'add-candidates--embedded h-full min-h-0' : 'mx-auto max-w-7xl',
      )}
    >
      <header
        className={cn(
          embedded
            ? 'app-modal__header'
            : 'mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between',
        )}
      >
        <div className={embedded ? 'app-modal__header-lead' : undefined}>
          <h1 className={embedded ? 'app-modal__title' : 'text-xl font-semibold text-[var(--text-primary)]'}>
            Add candidates
          </h1>
          <p className={embedded ? 'app-modal__description' : 'text-sm text-[var(--text-secondary)]'}>
            Create candidates manually, from a resume, or from LinkedIn.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {prefill?.jobTitle ? (
            <div className="hidden shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-4)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] sm:inline-flex">
              {prefill.jobTitle}
            </div>
          ) : null}
          {embedded ? (
            <button
              type="button"
              onClick={closePage}
              aria-label="Close"
              title="Close"
              className="app-modal__close"
            >
              <X className="h-[1.125rem] w-[1.125rem]" />
            </button>
          ) : null}
        </div>
      </header>

      <div
        className={cn(
          'grid min-h-0 flex-1 grid-cols-1',
          embedded ? 'add-candidates__content gap-4' : 'gap-5',
          'lg:grid-cols-[220px_1fr_280px]',
        )}
      >
        {/* Left sidebar */}
        <aside className="flex flex-col gap-4">
          <div className="form-panel">
            <div className="add-candidates__section-title">Candidates</div>
            <p className="add-candidates__section-sub">Add multiple candidates in one go.</p>
            <div className="mt-3 space-y-1.5">
              {candidates.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveCandidate(i)}
                  className={cn(
                    'add-candidates__nav-item',
                    activeCandidate === i && 'add-candidates__nav-item--active',
                  )}
                >
                  <span className="truncate">Candidate {i + 1}</span>
                  {candidates.length > 1 && (
                    <span className="rounded bg-[var(--bg-4)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {i + 1}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <Button variant="secondary" className="mt-3 w-full" onClick={addAnother}>
              <UserPlus className="h-4 w-4" />
              Add another candidate
            </Button>
          </div>
        </aside>

        {/* Center form */}
        <div className="form-panel overflow-y-auto">
          <div className={cn('flex flex-col', embedded ? 'gap-4' : 'gap-6')}>
            <div className="flex items-start gap-6">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  disabled={profileImageUploading}
                  onClick={() => profileImageInputRef.current?.click()}
                  className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-3)] transition hover:border-[rgba(var(--accent-rgb),0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--accent-rgb),0.35)] disabled:opacity-60"
                  aria-label="Upload profile photo"
                  title="Upload profile photo (JPEG or PNG, max 5 MB)"
                >
                <CandidateAvatarImg
                  src={profileImageDisplayUrl}
                  alt="Candidate profile"
                  className="h-full w-full object-cover"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-[var(--bg-4)]">
                      <User className="h-8 w-8 text-[var(--text-muted)]" />
                    </div>
                  }
                />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Camera className="h-6 w-6 text-white" aria-hidden />
                  </span>
                </button>
                <input
                  ref={profileImageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    void handleProfileImageSelect(file)
                    e.target.value = ''
                  }}
                />
                <p className="max-w-[5.5rem] text-center text-[10px] leading-tight text-[var(--text-muted)]">
                  {profileImageUploading ? 'Uploading…' : 'JPEG/PNG, max 5 MB'}
                </p>
                {profileImageError ? (
                  <p className="max-w-[8rem] text-center text-[10px] leading-tight text-rose-600">
                    {profileImageError}
                  </p>
                ) : null}
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="First name">
                  <Input
                    value={draft.firstName}
                    onChange={(e) => setDraft((d) => ({ ...d, firstName: e.target.value }))}
                    placeholder="First name"
                  />
                </Field>
                <Field label="Last name">
                  <Input
                    value={draft.lastName}
                    onChange={(e) => setDraft((d) => ({ ...d, lastName: e.target.value }))}
                    placeholder="Last name"
                  />
                </Field>
                <Field label="Email">
                  <EmailChipsField
                    emails={draft.emails}
                    onEmailsChange={(next) => setDraft((d) => ({ ...d, emails: next }))}
                  />
                </Field>
                <Field label="Phone number">
                  <Input
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                    placeholder="Phone number"
                  />
                </Field>
                <div className="sm:col-span-2">
                <Field label="Address">
                  <div className="relative">
                    <Input
                      value={draft.address}
                      onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
                      placeholder="Address"
                    />
                    <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  </div>
                </Field>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Add to role">
                <JobsDropdown
                  value={draft.roleId}
                  onChange={(jobId, jobTitle, client, jobDescription) => {
                    setDraft((d) => ({ ...d, roleId: jobId, role: jobTitle }))
                    setEvaluateJobId(jobId)
                    setEvaluateJobTitle(jobTitle)
                    setEvaluateJobClient(client)
                    setEvaluateJobDescription(jobDescription ?? '')
                  }}
                  placeholder="Select job"
                  selectedLabel={
                    draft.roleId && draft.role
                      ? draft.roleId === evaluateJobId && evaluateJobClient
                        ? `${draft.role} · ${evaluateJobClient}`
                        : draft.role
                      : undefined
                  }
                />
              </Field>
              <Field label="Locations">
                <Select
                  value={draft.locations}
                  onChange={(e) => setDraft((d) => ({ ...d, locations: e.target.value }))}
                >
                  <option value="">Select country / location</option>
                  {draft.locations && !LOCATION_SELECT_OPTIONS.includes(draft.locations) ? (
                    <option value={draft.locations}>{draft.locations}</option>
                  ) : null}
                  {LOCATION_SELECT_OPTIONS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="LinkedIn profile">
                <Input
                  value={draft.linkedIn}
                  onChange={(e) => setDraft((d) => ({ ...d, linkedIn: e.target.value }))}
                  placeholder="https://linkedin.com/in/..."
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  For AI import from LinkedIn, use the <span className="font-medium text-[var(--text-secondary)]">LinkedIn</span> tab on the right
                  (one URL).
                </p>
              </Field>
              <Field label="Tags">
                <Select
                  value={draft.tags}
                  onChange={(e) => setDraft((d) => ({ ...d, tags: e.target.value }))}
                >
                  <option value="">Select tags</option>
                  {draft.tags && !TAGS.includes(draft.tags) ? (
                    <option value={draft.tags}>{draft.tags}</option>
                  ) : null}
                  {TAGS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Job application rating">
              <FractionalStarRating
                value={draft.rating}
                onChange={handleRatingChange}
              />
            </Field>

            <Field label="Comment">
              <Textarea
                value={draft.comment}
                onChange={(e) => setDraft((d) => ({ ...d, comment: e.target.value }))}
                placeholder="Add notes about this candidate..."
                rows={4}
              />
            </Field>
          </div>
        </div>

        {/* Right sidebar - AI resume parsing */}
        <aside className="flex flex-col">
          <div className="form-panel flex flex-col">
            <h3 className="add-candidates__section-title">
              AI fills the form from a resume or LinkedIn
            </h3>
            <p className="add-candidates__section-sub">
              Pick a job, choose how you want to import, then run extract.
            </p>

            <div className="mt-3">
              <label className="form-field-label">Evaluate against job posting</label>
              <JobsDropdown
                value={evaluateJobId}
                onChange={(jobId, jobTitle, client, jobDescription) => {
                  setEvaluateJobId(jobId)
                  setEvaluateJobTitle(jobTitle)
                  setEvaluateJobClient(client)
                  setEvaluateJobDescription(jobDescription ?? '')
                  setDraft((d) => ({ ...d, roleId: jobId, role: jobTitle }))
                }}
                placeholder="Select job"
                className="mt-1"
                selectedLabel={
                  evaluateJobId && evaluateJobTitle
                    ? evaluateJobClient
                      ? `${evaluateJobTitle} · ${evaluateJobClient}`
                      : evaluateJobTitle
                    : undefined
                }
              />
            </div>

            <div className="mt-4" role="tablist" aria-label="Import source">
              <div className="segmented-control segmented-control--equal">
                <button
                  type="button"
                  role="tab"
                  aria-selected={importSourceTab === 'upload'}
                  data-active={importSourceTab === 'upload'}
                  onClick={() => setImportSourceTab('upload')}
                  className="segmented-control__item"
                >
                  <CloudUpload className="segmented-control__item-icon" aria-hidden />
                  <span className="truncate">Upload</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importSourceTab === 'linkedin'}
                  data-active={importSourceTab === 'linkedin'}
                  onClick={() => setImportSourceTab('linkedin')}
                  className="segmented-control__item"
                >
                  <Linkedin className="segmented-control__item-icon text-[#0A66C2]" aria-hidden />
                  <span className="truncate">LinkedIn</span>
                </button>
              </div>
            </div>

            <div
              className={cn(
                'form-surface mt-3 p-3',
                embedded ? 'min-h-[8.5rem]' : 'min-h-[11rem]',
              )}
              role="tabpanel"
            >
              {importSourceTab === 'upload' ? (
                <div
                  className={cn(
                    'flex h-full flex-col',
                    embedded ? 'min-h-[7.5rem]' : 'min-h-[10rem]',
                  )}
                >
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    Resume file
                  </p>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setResumeDropActive(true)
                    }}
                    onDragLeave={() => setResumeDropActive(false)}
                    onDrop={handleResumeDrop}
                    className={cn(
                      'flex flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed px-3 transition',
                      embedded ? 'py-5' : 'py-8',
                      resumeDropActive
                        ? 'border-[var(--accent-primary)] bg-[rgba(var(--accent-rgb),0.08)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-4)] hover:border-[rgba(var(--accent-rgb),0.35)]',
                    )}
                  >
                    <CloudUpload className="h-7 w-7 text-[var(--text-secondary)]" />
                    <p className="mt-2 text-center text-sm font-medium text-[var(--text-primary)]">
                      Drag and drop a resume here
                    </p>
                    <button
                      type="button"
                      className="add-candidates__upload-browse"
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                    >
                      Browse your computer
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleResumeBrowseSelect(file)
                        e.target.value = ''
                      }}
                    />
                  </div>
                  {resumeFile ? (
                    <p className="mt-2 truncate text-xs font-medium text-[var(--text-primary)]" title={resumeFile.name}>
                      {resumeFile.name}
                    </p>
                  ) : (
                    <p className="mt-2 text-[11px] text-[var(--text-muted)]">PDF, DOC, or DOCX</p>
                  )}
                </div>
              ) : (
                <div
                  className={cn(
                    'flex flex-col',
                    embedded ? 'min-h-[6.5rem]' : 'min-h-[8.5rem]',
                  )}
                >
                  <label
                    htmlFor="linkedin-import-url"
                    className="mb-2 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]"
                  >
                    LinkedIn profile URL
                  </label>
                  <Input
                    id="linkedin-import-url"
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    value={draft.linkedinImportInput}
                    onChange={(e) => setDraft((d) => ({ ...d, linkedinImportInput: e.target.value }))}
                    placeholder="https://www.linkedin.com/in/username"
                    disabled={linkedinCookieExpired === true}
                  />
                  {linkedinCookieExpired === true ? (
                    <div className="cookie-expired-banner mt-2">
                      LinkedIn cookie expired. Update it from the extension to
                      extract profiles.
                      {linkedinCookieMessage?.trim()
                        ? ` ${linkedinCookieMessage.trim()}`
                        : ''}
                    </div>
                  ) : linkedInImportParsedAll.length > 1 ? (
                    <p className="mt-2 text-[11px] font-medium text-amber-800">
                      Only one profile URL is supported. The first valid link will be used.
                    </p>
                  ) : (
                    <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]" />
                  )}
                </div>
              )}
            </div>

            {!resumeFile && importSourceTab === 'linkedin' && linkedInProfileUrlsParsed.length > 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Ready to import this LinkedIn profile
                {draft.linkedinImportInput.trim()
                  ? ' (from this tab)'
                  : draft.linkedIn.trim()
                    ? ' (from main form)'
                    : ''}
                .
              </p>
            ) : null}
            {resumeFile && importSourceTab === 'upload' ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Resume attached — extract will use this file.
              </p>
            ) : null}

            {resumeFile && importSourceTab === 'upload' ? (
              <label
                className={cn(
                  'add-candidate-fetch-photo mt-3',
                  linkedinCookieExpired === true &&
                    'add-candidate-fetch-photo--disabled',
                )}
              >
                <input
                  type="checkbox"
                  className="add-candidate-fetch-photo__input"
                  checked={
                    linkedinCookieExpired === true ? false : fetchCandidatePhoto
                  }
                  disabled={linkedinCookieExpired === true}
                  onChange={(e) => {
                    if (linkedinCookieExpired === true) {
                      setCookieExpiredModalOpen(true)
                      return
                    }
                    setFetchCandidatePhoto(e.target.checked)
                  }}
                />
                <span className="add-candidate-fetch-photo__text">
                  <span className="add-candidate-fetch-photo__label">
                    Fetch profile photo from resume
                  </span>
                  <span
                    className={cn(
                      'add-candidate-fetch-photo__hint',
                      linkedinCookieExpired === true &&
                        'add-candidate-fetch-photo__hint--error',
                    )}
                  >
                    {linkedinCookieExpired === true
                      ? 'Requires a valid LinkedIn cookie. Update it from the extension to fetch the photo — you can still extract below without it.'
                      : 'Off by default. When enabled, extraction runs in the background and the candidate appears on the board when finished.'}
                  </span>
                </span>
              </label>
            ) : null}

            {canRunExtract ? (
              <div className="mt-3 space-y-2">
                {extractError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {extractError}
                  </div>
                ) : null}
                <Button
                  className="w-full"
                  onClick={handleExtractWithAI}
                  disabled={
                    !evaluateJobId ||
                    !evaluateJobTitle ||
                    extracting ||
                    (importSourceTab === 'linkedin' &&
                      linkedinCookieExpired === true)
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  {extracting ? 'Extracting...' : 'Extract information with AI'}
                </Button>
                {showProfileNextCta ? (
                  <p className="text-center text-xs text-[var(--text-muted)]">
                    Form updated — review the fields, then use Next below to continue to candidate
                    details.
                  </p>
                ) : null}
              </div>
            ) : null}

          </div>
        </aside>
      </div>

      {showProfileNextCta ? (
        <div
          className={cn(
            'add-candidate-profile-cta flex w-full flex-col gap-3 sm:flex-row sm:items-center',
            embedded
              ? 'app-modal__footer app-modal__footer--split'
              : 'sticky bottom-0 z-10 mt-4 justify-between rounded-2xl border-t border-[var(--border)] px-4 py-3',
          )}
        >
          <div>
            <div className="add-candidate-profile-cta__title">Profile data loaded</div>
            <div className="add-candidate-profile-cta__desc">
              We filled the form from the resume or LinkedIn. Edit anything you need, then continue
              to candidate details
              {extractedCandidateCount > 1
                ? ` — preview all ${extractedCandidateCount} extracted candidates with top pagination, and save each one from there.`
                : " — you can save from there."}
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              className="sm:min-w-[140px]"
              type="button"
              onClick={openProfileFromExtract}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <CookieExpiredModal
        open={cookieExpiredModalOpen}
        variant="messaging"
        message={linkedinCookieMessage}
        onClose={() => setCookieExpiredModalOpen(false)}
      />

      <Modal
        open={generateIqModalOpen}
        onClose={() => {
          setGenerateIqModalOpen(false)
        }}
        title="Generate interview questions?"
        description="You changed the rating. Do you want to generate interview questions as well?"
        contentClassName="max-w-xl"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setPendingGenerateIq(false)
                setGenerateIqModalOpen(false)
              }}
            >
              No
            </Button>
            <Button
              onClick={() => {
                setPendingGenerateIq(true)
                setGenerateIqModalOpen(false)
              }}
            >
              Yes, generate
            </Button>
          </>
        }
      />
    </div>
  )
}
