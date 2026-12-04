import {
  Check,
  Copy,
  Globe,
  Link2,
  Loader2,
  Plus,
  Share2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createCandidateShares,
  disableCandidatePublicShare,
  enableCandidatePublicShare,
  isShareRevoked,
  listCandidateShares,
  revokeCandidateShares,
  sendCandidateShares,
  type CandidatePublicShareState,
} from '../api/candidateShare'
import { BRAND_NAME } from '../config/brandConfig'
import { Button } from '../ui/Button'
import { Modal, ModalFooter } from '../ui/Modal'
import { useToast } from '../ui/Toast'
import { cn } from '../ui/cn'
import {
  brandLogoImgHtml,
  normalizeOfferHtmlLogoForEmail,
  type BrandLogoVariant,
} from './brand/brandAssets'

function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildShareSubject(candidateName: string, jobTitle: string): string {
  const name = candidateName.trim() || 'a candidate'
  const role = jobTitle.trim()
  return role
    ? `Candidate shared for review: ${name} — ${role}`
    : `Candidate shared for review: ${name}`
}

type ShareEmailSurface = 'light' | 'dark'

function shareEmailPalette(surface: ShareEmailSurface) {
  if (surface === 'dark') {
    return {
      pageBg: '#0b1220',
      text: '#e8eef7',
      textMuted: '#94a3b8',
      textSoft: '#cbd5e1',
      cardBg: '#121a2b',
      cardBorder: '#243044',
      label: '#94a3b8',
      value: '#f1f5f9',
      ctaBg: '#14b8a6',
      ctaText: '#042f2e',
      link: '#2dd4bf',
    }
  }
  return {
    pageBg: '#ffffff',
    text: '#0f172a',
    textMuted: '#64748b',
    textSoft: '#334155',
    cardBg: '#f8fafc',
    cardBorder: '#e2e8f0',
    label: '#64748b',
    value: '#0f172a',
    ctaBg: '#0d9488',
    ctaText: '#ffffff',
    link: '#0d9488',
  }
}

/** Fixed HTML email body. Keep `{{share_url}}` for the backend magic-link replace. */
export function buildShareCandidateEmailHtml(args: {
  candidateName?: string
  jobTitle?: string
  companyName?: string
  seniority?: string
  rating?: string | number | null
  location?: string
  senderName?: string
  /** Preview can follow app theme; outbound email should stay `light`. */
  surface?: ShareEmailSurface
}): string {
  const surface = args.surface ?? 'light'
  const logoVariant: BrandLogoVariant = surface === 'dark' ? 'dark' : 'light'
  const c = shareEmailPalette(surface)

  const candidateName = escapeHtml(args.candidateName?.trim() || 'Candidate')
  const jobTitle = escapeHtml(args.jobTitle?.trim() || 'Open role')
  const companyName = escapeHtml(args.companyName?.trim() || '')
  const seniority = escapeHtml(args.seniority?.trim() || '')
  const location = escapeHtml(args.location?.trim() || '')
  const senderName = escapeHtml(args.senderName?.trim() || '')
  const ratingRaw =
    args.rating == null || String(args.rating).trim() === ''
      ? ''
      : String(args.rating).trim()
  const rating = escapeHtml(ratingRaw)

  const detailRows: string[] = []
  detailRows.push(
    `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;width:120px;vertical-align:top;">Candidate</td><td style="padding:6px 0;color:${c.value};font-size:14px;font-weight:600;">${candidateName}</td></tr>`,
  )
  detailRows.push(
    `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;vertical-align:top;">Role</td><td style="padding:6px 0;color:${c.value};font-size:14px;">${jobTitle}</td></tr>`,
  )
  if (companyName) {
    detailRows.push(
      `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;vertical-align:top;">Company</td><td style="padding:6px 0;color:${c.value};font-size:14px;">${companyName}</td></tr>`,
    )
  }
  if (seniority) {
    detailRows.push(
      `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;vertical-align:top;">Seniority</td><td style="padding:6px 0;color:${c.value};font-size:14px;text-transform:capitalize;">${seniority}</td></tr>`,
    )
  }
  if (location) {
    detailRows.push(
      `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;vertical-align:top;">Location</td><td style="padding:6px 0;color:${c.value};font-size:14px;">${location}</td></tr>`,
    )
  }
  if (rating) {
    detailRows.push(
      `<tr><td style="padding:6px 0;color:${c.label};font-size:13px;vertical-align:top;">Rating</td><td style="padding:6px 0;color:${c.value};font-size:14px;">${rating} / 5</td></tr>`,
    )
  }

  const logo = brandLogoImgHtml(logoVariant)
  const brand = escapeHtml(BRAND_NAME)
  const regards = senderName
    ? `${brand}`
    : brand

  return `
<div style="font-family:Arial,Helvetica,sans-serif;line-height:1.55;color:${c.text};background:${c.pageBg};max-width:640px;margin:0 auto;padding:20px 18px;border-radius:14px;">
  ${logo}
  <p style="margin:0 0 16px;font-size:15px;color:${c.text};">
    Please review this candidate for
    <strong style="color:${c.value};">${jobTitle}</strong>.
  </p>
  <div style="margin:0 0 20px;padding:16px 18px;border:1px solid ${c.cardBorder};border-radius:12px;background:${c.cardBg};">
    <p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${c.label};">
      Candidate details
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
      ${detailRows.join('')}
    </table>
  </div>
  <p style="margin:0 0 18px;font-size:15px;color:${c.text};">
    Click the button below to open the full candidate profile:
  </p>
  <p style="margin:0 0 8px;">
    <a href="{{share_url}}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 18px;border-radius:10px;background:${c.ctaBg};color:${c.ctaText};text-decoration:none;font-size:14px;font-weight:700;">
      View candidate profile
    </a>
  </p>
  <p style="margin:24px 0 0;font-size:14px;color:${c.textSoft};">
    Regards,<br />
    ${regards}
  </p>
</div>
`.trim()
}

function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

function apiErrorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const msg = String((e as { message: unknown }).message ?? '').trim()
    if (msg) return msg
  }
  return fallback
}

function formatShareSendStatus(item: {
  sent: boolean
  detail: string | null
}): { label: string; tone: 'success' | 'info' | 'error' } {
  if (item.sent) {
    return { label: 'Sent successfully', tone: 'success' }
  }
  const detail = (item.detail ?? '').trim().toLowerCase()
  if (detail.includes('already sent') || detail.includes('already shared')) {
    return {
      label: 'Already shared earlier',
      tone: 'info',
    }
  }
  if (detail) {
    return { label: detail, tone: 'error' }
  }
  return { label: 'Could not send', tone: 'error' }
}

type ShareChip = {
  email: string
  /** Already persisted as an active share on the server */
  existing: boolean
}

type ShareCandidateModalProps = {
  open: boolean
  onClose: () => void
  candidateId: number
  candidateName?: string
  jobTitle?: string
  companyName?: string
  seniority?: string
  rating?: string | number | null
  location?: string
  senderName?: string
  publicShareUrl?: string | null
  publicShareActive?: boolean
  onPublicShareUpdated?: (next: CandidatePublicShareState) => void
}

export function ShareCandidateModal({
  open,
  onClose,
  candidateId,
  candidateName,
  jobTitle,
  companyName,
  seniority,
  rating,
  location,
  senderName,
  publicShareUrl = null,
  publicShareActive = false,
  onPublicShareUpdated,
}: ShareCandidateModalProps) {
  const { push: pushToast } = useToast()
  const [chips, setChips] = useState<ShareChip[]>([])
  const [emailInput, setEmailInput] = useState('')
  const [loadingShares, setLoadingShares] = useState(false)
  const [revokingEmail, setRevokingEmail] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sendResults, setSendResults] = useState<
    Array<{ email: string; sent: boolean; detail: string | null }>
  >([])
  const [publicUrl, setPublicUrl] = useState<string | null>(publicShareUrl)
  const [publicActive, setPublicActive] = useState(publicShareActive)
  const [publicBusy, setPublicBusy] = useState(false)
  const [publicShareError, setPublicShareError] = useState<string | null>(null)
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const loadSeq = useRef(0)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const subject = useMemo(
    () => buildShareSubject(candidateName ?? '', jobTitle ?? ''),
    [candidateName, jobTitle],
  )

  const templateArgs = useMemo(
    () => ({
      candidateName,
      jobTitle,
      companyName,
      seniority,
      rating,
      location,
      senderName,
    }),
    [
      candidateName,
      companyName,
      jobTitle,
      location,
      rating,
      senderName,
      seniority,
    ],
  )

  /** Outbound email stays light for inbox clients. */
  const bodyHtmlForSend = useMemo(
    () =>
      normalizeOfferHtmlLogoForEmail(
        buildShareCandidateEmailHtml({
          ...templateArgs,
          surface: 'light',
        }),
      ),
    [templateArgs],
  )

  const applyPublicShareState = useCallback(
    (next: CandidatePublicShareState) => {
      setPublicUrl(next.public_share_url)
      setPublicActive(next.public_share_active)
      onPublicShareUpdated?.(next)
    },
    [onPublicShareUpdated],
  )

  const resetForm = useCallback(() => {
    setChips([])
    setEmailInput('')
    setError(null)
    setSendResults([])
    setRevokingEmail(null)
    setSending(false)
    setPublicBusy(false)
    setPublicShareError(null)
    setCopiedPublicUrl(false)
    setPublicUrl(publicShareUrl)
    setPublicActive(publicShareActive)
  }, [publicShareActive, publicShareUrl])

  useEffect(() => {
    if (!open) return
    setPublicUrl(publicShareUrl)
    setPublicActive(publicShareActive)
  }, [open, publicShareActive, publicShareUrl])

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    }
  }, [])

  const loadShares = useCallback(async () => {
    const seq = ++loadSeq.current
    setLoadingShares(true)
    setError(null)
    try {
      const list = await listCandidateShares(candidateId)
      if (seq !== loadSeq.current) return
      const next: ShareChip[] = []
      const seen = new Set<string>()
      for (const item of list) {
        const email = String(item.email ?? '').trim()
        if (!email) continue
        const key = email.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        const status = String(item.share_status ?? '')
          .trim()
          .toLowerCase()
        if (status && status !== 'active') continue
        next.push({ email, existing: true })
      }
      setChips(next)
    } catch (e: unknown) {
      if (seq !== loadSeq.current) return
      setError(apiErrorMessage(e, 'Failed to load existing shares'))
      setChips([])
    } finally {
      if (seq === loadSeq.current) setLoadingShares(false)
    }
  }, [candidateId])

  useEffect(() => {
    if (!open) return
    resetForm()
    void loadShares()
  }, [open, loadShares, resetForm])

  const newEmails = useMemo(
    () => chips.filter((c) => !c.existing).map((c) => c.email),
    [chips],
  )
  const canSendEmail =
    newEmails.length > 0 || isValidEmail(emailInput.trim())

  const addEmail = useCallback(
    (raw: string) => {
      const email = raw.trim()
      if (!email) return
      if (!isValidEmail(email)) {
        setError('Enter a valid email address')
        return
      }
      const exists = chips.some(
        (c) => c.email.toLowerCase() === email.toLowerCase(),
      )
      if (exists) {
        setEmailInput('')
        return
      }
      setError(null)
      setChips((prev) => [...prev, { email, existing: false }])
      setEmailInput('')
      setSendResults([])
    },
    [chips],
  )

  const removeChip = useCallback(
    async (chip: ShareChip) => {
      if (sending || revokingEmail) return
      if (!chip.existing) {
        setChips((prev) =>
          prev.filter((c) => c.email.toLowerCase() !== chip.email.toLowerCase()),
        )
        return
      }

      setRevokingEmail(chip.email)
      setError(null)
      try {
        const res = await revokeCandidateShares(candidateId, {
          emails: [chip.email],
        })
        const item = res.items?.[0]
        const detail = item?.detail?.trim() || null

        if (isShareRevoked(item)) {
          setChips((prev) =>
            prev.filter(
              (c) => c.email.toLowerCase() !== chip.email.toLowerCase(),
            ),
          )
          pushToast({
            title:
              detail?.toLowerCase() === 'share not found'
                ? 'Share not found'
                : 'Share revoked',
            description: chip.email,
          })
        } else {
          setError(detail || `Could not revoke share for ${chip.email}`)
        }
      } catch (e: unknown) {
        setError(apiErrorMessage(e, `Failed to revoke ${chip.email}`))
      } finally {
        setRevokingEmail(null)
      }
    },
    [candidateId, pushToast, revokingEmail, sending],
  )

  const handleSend = useCallback(async () => {
    if (sending || loadingShares || publicBusy) return

    const pendingInput = emailInput.trim()
    let workingChips = chips
    if (pendingInput) {
      if (!isValidEmail(pendingInput)) {
        setError('Enter a valid email address')
        return
      }
      if (
        !chips.some((c) => c.email.toLowerCase() === pendingInput.toLowerCase())
      ) {
        workingChips = [...chips, { email: pendingInput, existing: false }]
        setChips(workingChips)
        setEmailInput('')
      }
    }

    // Only create+send for new recipients. Active chips were already shared.
    const recipients = workingChips
      .filter((c) => !c.existing)
      .map((c) => c.email)
    if (recipients.length === 0) {
      setError('Add at least one email address')
      return
    }

    const subjectTrimmed = subject.trim()
    const bodyForSend = bodyHtmlForSend.trim()
    if (!subjectTrimmed || !bodyForSend) {
      setError('Share email template is missing')
      return
    }

    setSending(true)
    setError(null)
    setSendResults([])

    try {
      await createCandidateShares(candidateId, {
        emails: recipients,
        subject: subjectTrimmed,
        body: bodyForSend,
        is_html: true,
      })

      const sendRes = await sendCandidateShares(candidateId, {
        emails: recipients,
      })

      const items = Array.isArray(sendRes.items) ? sendRes.items : []
      setSendResults(items)

      const failed = items.filter((i) => !i.sent)
      const sentCount = items.filter((i) => i.sent).length
      const alreadySharedCount = failed.filter((i) => {
        const d = (i.detail ?? '').toLowerCase()
        return d.includes('already sent') || d.includes('already shared')
      }).length
      const hardFailedCount = failed.length - alreadySharedCount

      setChips((prev) =>
        prev.map((c) => ({
          ...c,
          existing: true,
        })),
      )

      if (failed.length === 0) {
        pushToast({
          title: 'Candidate shared',
          description:
            sentCount === 1
              ? `Email sent to ${items[0]?.email ?? 'recipient'}.`
              : `Emails sent to ${sentCount} recipients.`,
        })
        onClose()
      } else if (hardFailedCount === 0) {
        // Soft outcomes only (e.g. already sent) — keep modal open with success panel
        pushToast({
          title: 'Share complete',
          description:
            sentCount > 0
              ? `${sentCount} sent. ${alreadySharedCount} already shared earlier.`
              : 'These recipients were already shared earlier.',
        })
      } else if (sentCount > 0 || alreadySharedCount > 0) {
        pushToast({
          title: 'Share completed with notes',
          description: `${sentCount} sent${
            alreadySharedCount > 0
              ? `, ${alreadySharedCount} already shared`
              : ''
          }${hardFailedCount > 0 ? `, ${hardFailedCount} could not be sent` : ''}.`,
        })
      } else {
        setError('Unable to send share emails. Please try again.')
        pushToast({
          title: 'Share failed',
          description: 'No emails could be sent.',
        })
      }
    } catch (e: unknown) {
      setError(apiErrorMessage(e, 'Failed to share candidate'))
    } finally {
      setSending(false)
    }
  }, [
    bodyHtmlForSend,
    candidateId,
    chips,
    emailInput,
    loadingShares,
    onClose,
    publicBusy,
    pushToast,
    sending,
    subject,
  ])

  const copyPublicUrl = useCallback(async () => {
    const url = (publicUrl ?? '').trim()
    if (!url) return
    setPublicShareError(null)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedPublicUrl(true)
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopiedPublicUrl(false), 2000)
      pushToast({
        title: 'Link copied',
        description: 'Public share URL copied to clipboard.',
      })
    } catch {
      setPublicShareError(
        'Could not copy link. Select the URL and copy it manually.',
      )
    }
  }, [publicUrl, pushToast])

  const handleEnablePublicShare = useCallback(async () => {
    if (publicBusy || sending) return
    setPublicBusy(true)
    setPublicShareError(null)
    try {
      const res = await enableCandidatePublicShare(candidateId)
      const url = res.public_share_url?.trim() || null
      const active = res.public_share_active === true && !!url
      applyPublicShareState({
        public_share_url: url,
        public_share_active: active,
      })
      pushToast({
        title: publicActive ? 'New public link created' : 'Public link enabled',
        description: publicActive
          ? 'The previous open link no longer works.'
          : 'Anyone with the link can view this candidate.',
      })
    } catch (e: unknown) {
      setPublicShareError(
        apiErrorMessage(e, 'Failed to create public share link'),
      )
    } finally {
      setPublicBusy(false)
    }
  }, [
    applyPublicShareState,
    candidateId,
    publicActive,
    publicBusy,
    pushToast,
    sending,
  ])

  const handleDisablePublicShare = useCallback(async () => {
    if (publicBusy || sending) return
    setPublicBusy(true)
    setPublicShareError(null)
    try {
      const res = await disableCandidatePublicShare(candidateId)
      applyPublicShareState({
        public_share_url: res.public_share_url ?? null,
        public_share_active: res.public_share_active === true,
      })
      pushToast({
        title: 'Public sharing stopped',
        description: 'The open link no longer works for anyone.',
      })
    } catch (e: unknown) {
      setPublicShareError(
        apiErrorMessage(e, 'Failed to stop public sharing'),
      )
    } finally {
      setPublicBusy(false)
    }
  }, [applyPublicShareState, candidateId, publicBusy, pushToast, sending])

  const busy = sending || loadingShares || revokingEmail != null || publicBusy

  return (
    <Modal
      open={open}
      onClose={() => {
        if (sending || publicBusy) return
        onClose()
      }}
      title="Share candidate"
      description={
        candidateName?.trim()
          ? `Share ${candidateName.trim()} by email or open link.`
          : 'Share this candidate by email or open link.'
      }
      surface="form"
      contentClassName="max-w-2xl"
      footer={
        <ModalFooter split>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={sending || publicBusy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            icon={
              sending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Share2 className="h-4 w-4" aria-hidden />
              )
            }
            onClick={() => void handleSend()}
            disabled={busy || !canSendEmail}
          >
            {sending ? 'Sending…' : 'Send email'}
          </Button>
        </ModalFooter>
      }
    >
      <div className="space-y-5">
        <section
          className="candidate-share-public"
          aria-labelledby="public-share-heading"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
                <h3
                  id="public-share-heading"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  Anyone with the link
                </h3>
                <span
                  className={cn(
                    'inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                    publicActive
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-[var(--bg-3)] text-[var(--text-muted)]',
                  )}
                >
                  {publicActive ? 'Active' : 'Off'}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {publicActive
                  ? 'This open link works without login. Creating a new link disables the previous one.'
                  : 'Create an open link so anyone can view this candidate profile without an account.'}
              </p>
            </div>
            {!publicActive ? (
              <Button
                type="button"
                size="sm"
                icon={
                  publicBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" aria-hidden />
                  )
                }
                onClick={() => void handleEnablePublicShare()}
                disabled={publicBusy || sending}
              >
                {publicBusy ? 'Creating…' : 'Create link'}
              </Button>
            ) : null}
          </div>

          {publicShareError ? (
            <div
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
              role="alert"
            >
              {publicShareError}
            </div>
          ) : null}

          {publicActive && publicUrl ? (
            <div className="space-y-2.5">
              <div className="candidate-share-public__url-row">
                <input
                  type="text"
                  readOnly
                  value={publicUrl}
                  className="input font-mono text-xs"
                  aria-label="Public share URL"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={
                    copiedPublicUrl ? (
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden />
                    )
                  }
                  onClick={() => void copyPublicUrl()}
                  disabled={publicBusy || sending}
                  aria-label={copiedPublicUrl ? 'Copied' : 'Copy public link'}
                >
                  {copiedPublicUrl ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={
                    publicBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" aria-hidden />
                    )
                  }
                  onClick={() => void handleEnablePublicShare()}
                  disabled={publicBusy || sending}
                >
                  New link
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleDisablePublicShare()}
                  disabled={publicBusy || sending}
                >
                  Stop sharing
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        {error ? (
          <div
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label className="form-field-label" htmlFor="share-candidate-email">
            Email recipients
          </label>
          <div
            className={cn(
              'equipment-chip-picker mt-1.5',
              busy && 'equipment-chip-picker--disabled',
            )}
          >
            <div className="equipment-chip-picker__row">
              <input
                ref={emailInputRef}
                id="share-candidate-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addEmail(emailInput)
                  } else if (
                    e.key === 'Backspace' &&
                    !emailInput &&
                    chips.length > 0
                  ) {
                    void removeChip(chips[chips.length - 1]!)
                  }
                }}
                placeholder="name@company.com"
                className="input equipment-chip-picker__input"
                disabled={busy}
                autoComplete="email"
              />
              <Button
                type="button"
                size="sm"
                className="equipment-chip-picker__add"
                disabled={busy || !emailInput.trim()}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
                onClick={() => addEmail(emailInput)}
              >
                Add
              </Button>
            </div>
            {loadingShares ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                Loading existing shares…
              </p>
            ) : chips.length > 0 ? (
              <div
                className="equipment-chip-picker__chips"
                role="list"
                aria-label="Share recipients"
              >
                {chips.map((chip) => (
                  <span
                    key={chip.email.toLowerCase()}
                    className="equipment-chip-picker__chip"
                    role="listitem"
                    title={chip.existing ? 'Active share' : 'New recipient'}
                  >
                    {chip.email}
                    {chip.existing ? (
                      <span className="ml-1 text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                        active
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="equipment-chip-picker__chip-remove"
                      aria-label={`Remove ${chip.email}`}
                      disabled={busy}
                      onClick={() => void removeChip(chip)}
                    >
                      {revokingEmail === chip.email ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                      ) : (
                        <X className="h-3 w-3" aria-hidden />
                      )}
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                No active shares yet. Add emails to share this candidate.
              </p>
            )}
          </div>
        </div>

        {sendResults.length > 0 ? (
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-3 text-sm">
            <ul className="space-y-2">
              {sendResults.map((item) => {
                const status = formatShareSendStatus(item)
                return (
                  <li
                    key={item.email}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                  >
                    <span className="text-[var(--text-primary)]">{item.email}</span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        status.tone === 'success' && 'text-emerald-300',
                        status.tone === 'info' && 'text-sky-300',
                        status.tone === 'error' && 'text-amber-300',
                      )}
                    >
                      {status.label}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
