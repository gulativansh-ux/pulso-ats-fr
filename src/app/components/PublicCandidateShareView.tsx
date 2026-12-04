import {
  Download,
  FileCheck,
  FileText,
  Github,
  Linkedin,
  Loader2,
  MapPin,
  Menu,
  MessageCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PUBLIC_CANDIDATE_SHARE_UNAVAILABLE } from '../api/candidateShare'
import { BRAND_NAME } from '../config/brandConfig'
import {
  applicationStatusPillModifier,
  formatApplicationStatusLabel,
} from '../shared/applicationStatus'
import { CandidateAvatarImg } from '../shared/CandidateAvatarImg'
import { formatCandidateLanguageDisplay } from '../shared/candidateLanguage'
import { RatingStarsDisplay } from '../shared/RatingStarsDisplay'
import { useTheme } from '../theme/ThemeContext'
import { ThemeToggle } from '../theme/ThemeToggle'
import { cn } from '../ui/cn'
import { LogoMark } from './brand/LogoMark'
import type { ExtractedCandidateData } from './CandidateProfilePanel'

export type PublicShareComment = {
  comment?: string
  created_at?: string
  commenter_name?: string
}

type PublicTab = 'review-outcome' | 'comments' | 'resume'

type PublicCandidateShareViewProps = {
  loading?: boolean
  error?: string | null
  candidate: ExtractedCandidateData | null
  profileImageUrl?: string
  companyName?: string
  billRate?: string
  locationLabel?: string
  skills: string[]
  certifications: string[]
  comments: PublicShareComment[]
}

function firstNonEmpty(
  ...values: Array<string | null | undefined>
): string {
  for (const value of values) {
    const trimmed = (value ?? '').trim()
    if (trimmed && trimmed.toLowerCase() !== 'empty') return trimmed
  }
  return ''
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((word) => word[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  )
}

function formatSeniority(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function looksLikeHtml(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text.trim())
}

function toHttpHref(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith('//')) return `https:${value}`
  return `https://${value.replace(/^\/+/, '')}`
}

function linkedInHref(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value) || /linkedin\.com/i.test(value)) {
    return toHttpHref(value)
  }
  return `https://www.linkedin.com/in/${value.replace(/^@/, '').replace(/^\/+/, '')}`
}

function githubHref(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value) || /github\.com/i.test(value)) {
    return toHttpHref(value)
  }
  return `https://github.com/${value.replace(/^@/, '').replace(/^\/+/, '')}`
}

function resumeFileNameFromUrl(url: string): string {
  try {
    const path = new URL(url, window.location.origin).pathname
    const last = path.split('/').filter(Boolean).pop() ?? ''
    const decoded = decodeURIComponent(last)
    if (decoded && /\.pdf$/i.test(decoded)) return decoded
  } catch {
    /* ignore */
  }
  return 'Resume.pdf'
}

function formatShareRating(rating: number): string {
  if (!Number.isFinite(rating) || rating <= 0) return ''
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1)
}

function formatCommentDate(iso: string | undefined): string {
  if (!iso?.trim()) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function statusPillClass(status: string): string {
  const modifier = applicationStatusPillModifier(status)
  if (modifier.includes('consideration')) return 'pcs-pill--green'
  if (modifier.includes('underrated')) return 'pcs-pill--amber'
  if (modifier.includes('rejected') || modifier.includes('withdrawn')) {
    return 'pcs-pill--danger'
  }
  return 'pcs-pill--gray'
}

export function PublicCandidateShareView({
  loading = false,
  error = null,
  candidate,
  profileImageUrl,
  companyName,
  billRate,
  locationLabel,
  skills,
  certifications,
  comments,
}: PublicCandidateShareViewProps) {
  const { theme } = useTheme()
  const [activeTab, setActiveTab] = useState<PublicTab>('review-outcome')

  const name = candidate?.name?.trim() || 'Candidate'
  const jobTitle = firstNonEmpty(candidate?.jobTitle)
  const seniority = formatSeniority(candidate?.seniority ?? '')
  const language = formatCandidateLanguageDisplay(candidate?.language)
  const location = firstNonEmpty(locationLabel, candidate?.address)
  const resumeUrl = candidate?.resumeUrl?.trim() || ''
  const resumeFileName = resumeUrl
    ? resumeFileNameFromUrl(resumeUrl)
    : 'Resume.pdf'
  const ratingValue = candidate?.ratingDisplay ?? 0
  const ratingLabel = formatShareRating(ratingValue)
  const status = candidate?.applicationStatus ?? 'in_consideration'
  const statusLabel = formatApplicationStatusLabel(status)
  const linkedIn = linkedInHref(candidate?.linkedIn ?? '')
  const github = githubHref(candidate?.github ?? '')
  const videos = candidate?.videos?.filter((video) => video.view_url) ?? []
  const reviewHtml =
    candidate?.transcriptReviewHtml?.trim() ||
    candidate?.evaluationText?.trim() ||
    ''
  const questionReviews = candidate?.transcriptQuestionReviews ?? []
  const reviewRating = formatShareRating(candidate?.transcriptReviewRating ?? 0)
  const summaryHtml = candidate?.summaryHtml?.trim() || ''
  const summaryText = candidate?.summary?.join(' ') ?? ''
  const hasSummary = Boolean(summaryHtml || summaryText)
  const hasSidebar = videos.length > 0

  useEffect(() => {
    const previous = document.title
    if (candidate?.name?.trim()) {
      document.title = `Candidate · ${candidate.name.trim()}`
    } else {
      document.title = 'Shared candidate'
    }
    return () => {
      document.title = previous
    }
  }, [candidate?.name])

  const roleLine = useMemo(() => {
    const parts = [jobTitle, seniority.toLowerCase() || ''].filter(Boolean)
    return parts.join(' · ')
  }, [jobTitle, seniority])

  return (
    <div className="pcs">
      <header className="pcs-topbar">
        <div className="pcs-brand">
          <LogoMark
            size={26}
            variant={theme === 'light' ? 'light' : 'gradient'}
          />
        </div>
        {candidate ? (
          <div className="pcs-crumbs">
            <span>Pipeline</span>
            <span className="pcs-crumbs__sep">/</span>
            {jobTitle ? (
              <>
                <span>{jobTitle}</span>
                <span className="pcs-crumbs__sep">/</span>
              </>
            ) : null}
            <b>{name}</b>
          </div>
        ) : null}
        <div className="pcs-topbar__spacer" />
        <ThemeToggle />
        {resumeUrl ? (
          <a
            className="pcs-iconbtn"
            href={resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Download resume"
            aria-label="Download resume"
          >
            <Download className="h-4 w-4" aria-hidden />
          </a>
        ) : (
          <button
            type="button"
            className="pcs-iconbtn"
            disabled
            title="Resume not available"
            aria-label="Resume not available"
          >
            <Download className="h-4 w-4" aria-hidden />
          </button>
        )}
      </header>

      <div className="pcs-wrap">
        {loading ? (
          <div className="pcs-status">
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
            <p>Loading shared candidate…</p>
          </div>
        ) : error || !candidate ? (
          <div className="pcs-status">
            <div className="pcs-status__card">
              <h1>{PUBLIC_CANDIDATE_SHARE_UNAVAILABLE}</h1>
              {error && error !== PUBLIC_CANDIDATE_SHARE_UNAVAILABLE ? (
                <p>{error}</p>
              ) : (
                <p>
                  This link may have expired or been turned off. Ask the sender
                  for a new one.
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <section className="pcs-headcard">
              <div className="pcs-headtop">
                <div className="pcs-avatar">
                  <CandidateAvatarImg
                    src={profileImageUrl}
                    fallback={<span>{getInitials(name)}</span>}
                  />
                </div>
                <div className="pcs-headtop__main">
                  <div className="pcs-hname">
                    <h1>{name}</h1>
                    <span className={cn('pcs-pill', statusPillClass(status))}>
                      {statusLabel}
                    </span>
                  </div>
                  {roleLine ? <div className="pcs-role">{roleLine}</div> : null}
                  {location ? (
                    <div className="pcs-loc">
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      {location}
                    </div>
                  ) : null}
                </div>
                {jobTitle || companyName ? (
                  <div className="pcs-applied">
                    <div className="k">Applied for</div>
                    <div className="v">{jobTitle || 'Open role'}</div>
                    {companyName ? (
                      <div className="co">{companyName}</div>
                    ) : null}
                  </div>
                ) : null}
                {ratingLabel ? (
                  <div className="pcs-rating">
                    <div className="pcs-rating__stars">
                      <RatingStarsDisplay
                        value={ratingValue}
                        sizeClass="h-4 w-4"
                        colorVariant={candidate.ratingColor}
                        solid
                      />
                      <span className="pcs-rating__n">{ratingLabel}</span>
                      <span className="pcs-rating__d">/ 5</span>
                    </div>
                    <small>Recruiter rating</small>
                  </div>
                ) : null}
              </div>

              <div className="pcs-details">
                {billRate ? (
                  <div className="pcs-field">
                    <div className="k">Bill rate</div>
                    <div className="v">${billRate}</div>
                  </div>
                ) : null}
                <div className="pcs-field">
                  <div className="k">Seniority</div>
                  {seniority ? (
                    <div className="v">{seniority}</div>
                  ) : (
                    <div className="v muted">Not provided</div>
                  )}
                </div>
                <div className="pcs-field">
                  <div className="k">Language</div>
                  {language ? (
                    <div className="v" title={language}>
                      {language}
                    </div>
                  ) : (
                    <div className="v muted">Not provided</div>
                  )}
                </div>
                <div className="pcs-field">
                  <div className="k">Links</div>
                  {linkedIn || github ? (
                    <div className="v">
                      <div className="links">
                        {linkedIn ? (
                          <a
                            href={linkedIn}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Linkedin className="h-3.5 w-3.5" aria-hidden />
                            LinkedIn
                          </a>
                        ) : null}
                        {github ? (
                          <a
                            href={github}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Github className="h-3.5 w-3.5" aria-hidden />
                            GitHub
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="v muted">Not provided</div>
                  )}
                </div>
              </div>
            </section>

            <div className="pcs-tabs" role="tablist" aria-label="Profile sections">
              <button
                type="button"
                role="tab"
                className={cn('pcs-tab', activeTab === 'review-outcome' && 'is-on')}
                aria-selected={activeTab === 'review-outcome'}
                onClick={() => setActiveTab('review-outcome')}
              >
                <FileCheck aria-hidden />
                Review outcome
              </button>
              <button
                type="button"
                role="tab"
                className={cn('pcs-tab', activeTab === 'comments' && 'is-on')}
                aria-selected={activeTab === 'comments'}
                onClick={() => setActiveTab('comments')}
              >
                <MessageCircle aria-hidden />
                Comments
              </button>
              <button
                type="button"
                role="tab"
                className={cn('pcs-tab', activeTab === 'resume' && 'is-on')}
                aria-selected={activeTab === 'resume'}
                onClick={() => setActiveTab('resume')}
              >
                <FileText aria-hidden />
                Resume
              </button>
            </div>

            <div className={cn('pcs-body', !hasSidebar && 'pcs-body--solo')}>
              <div>
                {activeTab === 'resume' ? (
                  <div className="pcs-card">
                    <h2>Summary</h2>
                    {hasSummary ? (
                      summaryHtml && looksLikeHtml(summaryHtml) ? (
                        <div
                          className="pcs-summary candidate-eval-prose"
                          dangerouslySetInnerHTML={{ __html: summaryHtml }}
                        />
                      ) : (
                        <p className="sum">{summaryHtml || summaryText}</p>
                      )
                    ) : (
                      <p className="sum">No summary available.</p>
                    )}

                    {skills.length > 0 ? (
                      <>
                        <h2 className="mt">Top skills</h2>
                        <div className="pcs-skills">
                          {skills.map((skill) => (
                            <span key={skill} className="pcs-skill">
                              {skill}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : null}

                    {certifications.length > 0 ? (
                      <>
                        <h2 className="mt">Certifications</h2>
                        <div className="pcs-skills">
                          {certifications.map((item) => (
                            <span key={item} className="pcs-skill">
                              {item}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : null}

                    <h2 className="mt">Resume</h2>
                    <div className="pcs-viewer">
                      <div className="pcs-viewer__bar">
                        <div className="pcs-viewer__fname">
                          <Menu className="h-4 w-4" aria-hidden />
                          <span>{resumeFileName}</span>
                        </div>
                        <div className="pcs-viewer__sp" />
                        {resumeUrl ? (
                          <div className="pcs-viewer__ctrl">
                            <a
                              href={resumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Download resume"
                              aria-label="Download resume"
                            >
                              <Download className="h-4 w-4" aria-hidden />
                            </a>
                          </div>
                        ) : null}
                      </div>
                      <div className="pcs-viewer__page">
                        {resumeUrl ? (
                          <iframe
                            title={resumeFileName}
                            src={resumeUrl}
                            className="pcs-viewer__iframe"
                          />
                        ) : (
                          <div className="pcs-viewer__empty">
                            <FileText className="h-10 w-10" aria-hidden />
                            <p>PDF not available for this candidate.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeTab === 'review-outcome' ? (
                  <div className="pcs-card">
                    <h2>Review outcome</h2>
                    {reviewHtml || questionReviews.length > 0 ? (
                      <>
                        {reviewRating ? (
                          <p className="sum pcs-review-rating">
                            Assessment rating {reviewRating} / 5
                          </p>
                        ) : null}
                        {reviewHtml ? (
                          looksLikeHtml(reviewHtml) ? (
                            <div
                              className="pcs-summary candidate-eval-prose"
                              dangerouslySetInnerHTML={{ __html: reviewHtml }}
                            />
                          ) : (
                            <p className="sum">{reviewHtml}</p>
                          )
                        ) : null}
                        {questionReviews.length > 0 ? (
                          <div className="pcs-qa">
                            {questionReviews.map((item, index) => (
                              <div
                                key={`${index}-${item.question.slice(0, 40)}`}
                                className="pcs-qa__item"
                              >
                                <div className="pcs-qa__q">
                                  <span className="pcs-qa__badge">
                                    Q{index + 1}
                                  </span>
                                  {item.question}
                                </div>
                                <div className="pcs-qa__a">
                                  {item.answered
                                    ? item.summary || 'Answered'
                                    : 'Not answered'}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="pcs-empty">
                        The review outcome will appear here once it is available.
                      </div>
                    )}
                  </div>
                ) : null}

                {activeTab === 'comments' ? (
                  <div className="pcs-card">
                    <h2>Comments</h2>
                    {comments.length === 0 ? (
                      <div className="pcs-empty">No comments yet.</div>
                    ) : (
                      <div className="pcs-comments">
                        {comments.map((entry, index) => {
                          const body = (entry.comment ?? '').trim()
                          if (!body) return null
                          return (
                            <article
                              key={`${entry.created_at ?? 'c'}-${index}`}
                              className="pcs-comment"
                            >
                              <div className="pcs-comment__meta">
                                <span className="pcs-comment__author">
                                  {entry.commenter_name?.trim() || BRAND_NAME}
                                </span>
                                {formatCommentDate(entry.created_at) ? (
                                  <span className="pcs-comment__date">
                                    {formatCommentDate(entry.created_at)}
                                  </span>
                                ) : null}
                              </div>
                              {looksLikeHtml(body) ? (
                                <div
                                  className="pcs-comment__body candidate-eval-prose"
                                  dangerouslySetInnerHTML={{ __html: body }}
                                />
                              ) : (
                                <div className="pcs-comment__body">{body}</div>
                              )}
                            </article>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {hasSidebar ? (
                <aside>
                  <div className="pcs-mini">
                    <h3>Interview recording</h3>
                    <div className="pcs-video-list">
                      {videos.map((video, index) => (
                        <div key={`${video.view_url}-${index}`}>
                          <div className="pcs-video">
                            <video controls preload="metadata">
                              <source
                                src={video.view_url}
                                {...(video.mime_type
                                  ? { type: video.mime_type }
                                  : {})}
                              />
                              Your browser does not support the video tag.
                            </video>
                          </div>
                          {video.filename ? (
                            <div
                              className="pcs-video__name"
                              title={video.filename}
                            >
                              {video.filename}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
