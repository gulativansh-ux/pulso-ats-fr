import { Briefcase, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiJson } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { cn } from '../ui/cn'

type JobItem = {
  job_id: number | string
  job_title: string
  job_description?: string
  client: string
  company_logo_url?: string
  created_at?: string
  recruiter_name?: string
}

function normalizeJobRow(raw: Record<string, unknown>): JobItem | null {
  const id = raw.job_id
  if (id == null) return null
  const job_id = typeof id === 'number' && !Number.isNaN(id) ? id : String(id)
  return {
    job_id,
    job_title: typeof raw.job_title === 'string' ? raw.job_title : String(raw.job_title ?? ''),
    job_description: typeof raw.job_description === 'string' ? raw.job_description : undefined,
    client: typeof raw.client === 'string' ? raw.client : String(raw.client ?? ''),
    company_logo_url: typeof raw.company_logo_url === 'string' ? raw.company_logo_url : undefined,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    recruiter_name: typeof raw.recruiter_name === 'string' ? raw.recruiter_name : undefined,
  }
}

type JobsResponse = {
  total: number
  total_entries: number
  jobs: JobItem[]
}

const PAGE_SIZE = 100

type Props = {
  value: string
  onChange: (
    jobId: string,
    jobTitle: string,
    client: string,
    jobDescription?: string,
    companyLogoUrl?: string,
  ) => void
  placeholder?: string
  className?: string
  /** Optional label to show when value is set but job not in loaded list */
  selectedLabel?: string
  /** Toolbar style: black field with icon (Candidates page) */
  variant?: 'default' | 'toolbar'
}

export function JobsDropdown({
  value,
  onChange,
  placeholder = 'Select job',
  className,
  selectedLabel,
  variant = 'default',
}: Props) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [jobs, setJobs] = useState<JobItem[]>([])
  const [page, setPage] = useState(0)
  const [totalEntries, setTotalEntries] = useState(0)
  const [loading, setLoading] = useState(false)
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuRect, setMenuRect] = useState<{ left: number; width: number; top: number } | null>(null)

  const totalPages = Math.ceil(totalEntries / PAGE_SIZE) || 1
  const selectedJob = jobs.find((j) => String(j.job_id) === value)

  const fetchJobs = useCallback(
    async (pageNum: number, append = false) => {
      if (!user?.id) return
      setLoading(true)
      setError(null)
      try {
        const res = await apiJson<JobsResponse>(
          `/jobs?user_uuid=${encodeURIComponent(user.id)}&page=${pageNum}`,
        )
        const rawList = res?.jobs ?? []
        const list = rawList
          .map((j) => normalizeJobRow(j as unknown as Record<string, unknown>))
          .filter((x): x is JobItem => x != null)
        const total = res?.total_entries ?? res?.total ?? 0
        setTotalEntries(total)
        setJobs((prev) => (append ? [...prev, ...list] : list))
      } catch (err: any) {
        setError(err?.message ?? 'Failed to load jobs')
        if (!append) setJobs([])
      } finally {
        setHasFetchedOnce(true)
        setLoading(false)
      }
    },
    [user?.id],
  )

  useEffect(() => {
    if (!user?.id) return
    setHasFetchedOnce(false)
    void fetchJobs(0, false)
  }, [user?.id, fetchJobs])

  useEffect(() => {
    if (!open) return
    if (jobs.length > 0 || loading || hasFetchedOnce) return
    setPage(0)
    void fetchJobs(0)
  }, [open, fetchJobs, jobs.length, loading, hasFetchedOnce])

  const handlePagePrev = useCallback(() => {
    const next = Math.max(0, page - 1)
    setPage(next)
    fetchJobs(next)
  }, [page, fetchJobs])

  const handlePageNext = useCallback(() => {
    const next = Math.min(totalPages - 1, page + 1)
    setPage(next)
    fetchJobs(next)
  }, [page, totalPages, fetchJobs])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || loading) return
    const { scrollTop, scrollHeight, clientHeight } = el
    if (scrollTop + clientHeight >= scrollHeight - 20) {
      const nextPage = page + 1
      if (nextPage < totalPages) {
        setPage(nextPage)
        fetchJobs(nextPage, true)
      }
    }
  }, [page, totalPages, loading, fetchJobs])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const t = e.target as Node
      const insideTrigger = containerRef.current?.contains(t)
      const insideMenu = menuRef.current?.contains(t)
      if (!insideTrigger && !insideMenu) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const syncMenuPosition = useCallback(() => {
    const root = containerRef.current
    if (!root) return
    const btn = root.querySelector('button')
    if (!(btn instanceof HTMLElement)) return
    const r = btn.getBoundingClientRect()
    const gap = 8
    setMenuRect({ left: r.left, width: Math.max(r.width, 280), top: r.bottom + gap })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    syncMenuPosition()
  }, [open, syncMenuPosition])

  useEffect(() => {
    if (!open) {
      setMenuRect(null)
      return
    }
    const onResize = () => syncMenuPosition()
    const onScroll = () => syncMenuPosition()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, syncMenuPosition])

  const displayLabel = selectedJob
    ? `${selectedJob.job_title} · ${selectedJob.client}`
    : selectedLabel && value
      ? selectedLabel
      : undefined

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative',
        variant === 'toolbar' && 'min-w-0 max-w-full w-full',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          variant === 'toolbar' ? 'job-select-trigger' : 'form-control-trigger',
          open && (variant === 'toolbar' ? 'job-select-trigger--open' : 'form-control-trigger--open'),
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {variant === 'toolbar' ? (
          <>
            <span className="job-select-trigger__leading" aria-hidden>
              <Briefcase />
            </span>
            <span
              className={cn(
                'job-select-trigger__label',
                displayLabel ? 'job-select-trigger__value' : 'job-select-trigger__placeholder',
              )}
              title={displayLabel ?? undefined}
            >
              {displayLabel ?? placeholder}
            </span>
            <span
              className={cn('job-select-trigger__chevron', open && 'job-select-trigger__chevron--open')}
              aria-hidden
            >
              <ChevronDown />
            </span>
          </>
        ) : (
          <>
            <span
              className={cn(
                'min-w-0 truncate',
                displayLabel ? 'font-semibold text-[var(--text-primary)]' : 'form-control-trigger__placeholder',
              )}
            >
              {displayLabel ?? placeholder}
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-[var(--text-muted)] transition',
                open && 'rotate-180',
              )}
              aria-hidden
            />
          </>
        )}
      </button>
      {open &&
        menuRect &&
        createPortal(
          <div
            ref={menuRef}
            className="jobs-dropdown-menu app-portal fixed"
            style={{
              zIndex: 20000,
              left: menuRect.left,
              width: menuRect.width,
              top: menuRect.top,
            }}
            role="listbox"
          >
            <div className="jobs-dropdown-menu__header">
              <button
                type="button"
                onClick={handlePagePrev}
                disabled={page === 0}
                className="jobs-dropdown-menu__pager-btn"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="jobs-dropdown-menu__pager-label">
                Page {page + 1} of {totalPages}
              </span>
              <button
                type="button"
                onClick={handlePageNext}
                disabled={page >= totalPages - 1}
                className="jobs-dropdown-menu__pager-btn"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="jobs-dropdown-menu__list"
            >
              {loading && jobs.length === 0 ? (
                <div className="jobs-dropdown-menu__status">Loading jobs…</div>
              ) : error ? (
                <div className="jobs-dropdown-menu__status jobs-dropdown-menu__status--error">
                  {error}
                </div>
              ) : jobs.length === 0 ? (
                <div className="jobs-dropdown-menu__status">No jobs found</div>
              ) : (
                <>
                  {jobs.map((job) => {
                    const selected = value === String(job.job_id)
                    return (
                      <button
                        key={String(job.job_id)}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onChange(
                            String(job.job_id),
                            job.job_title,
                            job.client,
                            job.job_description,
                            job.company_logo_url,
                          )
                          setOpen(false)
                        }}
                        className={cn(
                          'jobs-dropdown-menu__item',
                          selected && 'jobs-dropdown-menu__item--selected',
                        )}
                      >
                        <span className="jobs-dropdown-menu__item-title">{job.job_title}</span>
                        <span className="jobs-dropdown-menu__item-sub">{job.client}</span>
                      </button>
                    )
                  })}
                  {loading && jobs.length > 0 ? (
                    <div className="jobs-dropdown-menu__status py-3">Loading more…</div>
                  ) : null}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
