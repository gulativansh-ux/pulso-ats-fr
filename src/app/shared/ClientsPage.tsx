import {
  ArrowLeft,
  Briefcase,
  Building2,
  ChevronRight,
  FileText,
  Loader2,
  Phone,
  Search,
  StickyNote,
  Upload,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  companyIsActive,
  type AdminCompanyDetail,
} from '../api/adminCompanies'
import {
  listCompanyDocuments,
  uploadCompanyDocuments,
  type CompanyDocument,
} from '../api/companyDocuments'
import {
  detailToContacts,
  getClientDetail,
  listClientMembers,
  listClientsForUser,
  createCompanyNote,
  listCompanyHiredCandidates,
  listCompanyNotes,
  type ClientListItem,
  type CompanyHiredCandidate,
  type CompanyNote,
} from '../api/clients'
import { ClientCompanyNotesPanel } from './ClientCompanyNotesPanel'
import { ClientDocumentsList } from './ClientDocumentsList'
import { DeleteCandidateFromJobButton } from '../components/DeleteCandidateFromJobButton'
import { apiJson } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { useToast } from '../ui/Toast'
import { cn } from '../ui/cn'
import { formatPipelineStageLabel } from './pipelineStage'

type JobRowLite = { client?: string | null; job_status?: string | null }
type ClientTab = 'overview' | 'contacts' | 'documents' | 'hired' | 'notes'

function parseCompanyId(raw: string | undefined): number | null {
  if (!raw?.trim()) return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

const TABS: { id: ClientTab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: Building2 },
  { id: 'contacts', label: 'Company members', icon: Users },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'hired', label: 'Hired candidates', icon: UserCheck },
  { id: 'notes', label: 'Notes', icon: StickyNote },
]

export function ClientsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { companyId: companyIdParam } = useParams<{ companyId?: string }>()
  const selectedId = parseCompanyId(companyIdParam)
  const isDetailView = selectedId != null

  const role = user?.role === 'admin' ? 'admin' : 'recruiter'

  const [clients, setClients] = useState<ClientListItem[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<ClientTab>('overview')

  const [detail, setDetail] = useState<AdminCompanyDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [membersLoading, setMembersLoading] = useState(false)
  const [contacts, setContacts] = useState<ReturnType<typeof detailToContacts>>([])
  const [openJobsCount, setOpenJobsCount] = useState<number | null>(null)
  const [openJobsByClientName, setOpenJobsByClientName] = useState<Record<string, number>>({})
  const [uploadingDocuments, setUploadingDocuments] = useState(false)
  const [hiredCandidates, setHiredCandidates] = useState<CompanyHiredCandidate[]>([])
  const [hiredLoading, setHiredLoading] = useState(false)
  const [hiredError, setHiredError] = useState<string | null>(null)
  const [companyNotes, setCompanyNotes] = useState<CompanyNote[]>([])
  const [notesLoading, setNotesLoading] = useState(false)
  const [notesError, setNotesError] = useState<string | null>(null)
  const [notePosting, setNotePosting] = useState(false)
  const [notePostError, setNotePostError] = useState<string | null>(null)
  const documentFileInputRef = useRef<HTMLInputElement>(null)
  const { push: pushToast } = useToast()

  const fetchClients = useCallback(async () => {
    if (!user?.id) return
    setListLoading(true)
    setListError(null)
    try {
      const list = await listClientsForUser(role, user.id)
      setClients(list)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load clients'
      setListError(msg)
      setClients([])
    } finally {
      setListLoading(false)
    }
  }, [role, user?.id])

  useEffect(() => {
    void fetchClients()
  }, [fetchClients])

  useEffect(() => {
    if (!user?.id || isDetailView) return
    let cancelled = false
    void (async () => {
      try {
        const jobsRes = await apiJson<{ jobs?: JobRowLite[] }>(
          `/jobs?user_uuid=${encodeURIComponent(user.id)}&page=0`,
        )
        if (cancelled) return
        const jobs = Array.isArray(jobsRes?.jobs) ? jobsRes.jobs : []
        const counts: Record<string, number> = {}
        for (const j of jobs) {
          if ((j.job_status ?? 'active').toLowerCase() !== 'active') continue
          const key = j.client?.trim().toLowerCase()
          if (!key) continue
          counts[key] = (counts[key] ?? 0) + 1
        }
        setOpenJobsByClientName(counts)
      } catch {
        if (!cancelled) setOpenJobsByClientName({})
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isDetailView, user?.id])

  useEffect(() => {
    setActiveTab('overview')
  }, [selectedId])

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter((c) => c.company_name.toLowerCase().includes(q))
  }, [clients, search])

  const selectedClient = useMemo(
    () => clients.find((c) => c.company_id === selectedId) ?? null,
    [clients, selectedId],
  )

  const loadClientPanel = useCallback(async () => {
    if (!selectedId || !user?.id) return
    setDetailLoading(true)
    setMembersLoading(true)
    setHiredLoading(true)
    setHiredError(null)
    setNotesLoading(true)
    setNotesError(null)
    setNotePostError(null)
    setOpenJobsCount(null)

    const listItem = clients.find((c) => c.company_id === selectedId)

    const [detailRes, membersRes, hiredRes, notesRes] = await Promise.all([
      getClientDetail(selectedId, role),
      listClientMembers(selectedId),
      listCompanyHiredCandidates(selectedId).catch((err: unknown) => {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to load hired candidates'
        setHiredError(msg)
        return null
      }),
      listCompanyNotes(selectedId).catch((err: unknown) => {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to load notes'
        setNotesError(msg)
        return null
      }),
    ])

    const mergedDocuments: CompanyDocument[] =
      detailRes?.documents?.length
        ? detailRes.documents
        : (listItem?.documents ?? [])

    setDetail(
      detailRes
        ? { ...detailRes, documents: mergedDocuments }
        : null,
    )
    setContacts(detailToContacts(detailRes, membersRes))
    setHiredCandidates(hiredRes?.candidates ?? [])
    setCompanyNotes(notesRes?.notes ?? [])
    setDetailLoading(false)
    setMembersLoading(false)
    setHiredLoading(false)
    setNotesLoading(false)

    try {
      const jobsRes = await apiJson<{ jobs?: JobRowLite[] }>(
        `/jobs?user_uuid=${encodeURIComponent(user.id)}&page=0`,
      )
      const name =
        detailRes?.company_name?.trim() ||
        selectedClient?.company_name?.trim() ||
        ''
      const jobs = Array.isArray(jobsRes?.jobs) ? jobsRes.jobs : []
      const count = name
        ? jobs.filter(
            (j) =>
              (j.client?.trim().toLowerCase() ?? '') === name.toLowerCase() &&
              (j.job_status ?? 'active').toLowerCase() === 'active',
          ).length
        : 0
      setOpenJobsCount(count)
    } catch {
      setOpenJobsCount(null)
    }
  }, [clients, role, selectedClient?.company_name, selectedId, user?.id])

  useEffect(() => {
    if (!isDetailView) return
    void loadClientPanel()
  }, [isDetailView, loadClientPanel])

  const clientDocuments = useMemo(
    () => detail?.documents ?? selectedClient?.documents ?? [],
    [detail?.documents, selectedClient?.documents],
  )

  const companyAuthUserId = useMemo(
    () =>
      detail?.auth_user_id?.trim() ||
      selectedClient?.auth_user_id?.trim() ||
      undefined,
    [detail?.auth_user_id, selectedClient?.auth_user_id],
  )

  const canUploadDocuments = role === 'admin' && selectedId != null

  const refreshCompanyNotes = useCallback(async () => {
    if (selectedId == null) return
    setNotesLoading(true)
    setNotesError(null)
    try {
      const res = await listCompanyNotes(selectedId)
      setCompanyNotes(res.notes)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load notes'
      setNotesError(msg)
    } finally {
      setNotesLoading(false)
    }
  }, [selectedId])

  const handlePostCompanyNote = useCallback(
    async (body: string, files: File[]): Promise<boolean> => {
      if (import.meta.env.DEV) {
        console.log('[CompanyNotes] handlePostCompanyNote called', {
          selectedId,
          bodyLength: body.trim().length,
          filesCount: files.length,
          files: files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
        })
      }
      if (selectedId == null) {
        if (import.meta.env.DEV) {
          console.warn('[CompanyNotes] handlePostCompanyNote aborted — no selectedId')
        }
        return false
      }
      setNotePosting(true)
      setNotePostError(null)
      try {
        await createCompanyNote(selectedId, { body, files })
        pushToast({ title: 'Note saved' })
        await refreshCompanyNotes()
        if (import.meta.env.DEV) {
          console.log('[CompanyNotes] handlePostCompanyNote success')
        }
        return true
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Failed to save note'
        if (import.meta.env.DEV) {
          console.error('[CompanyNotes] handlePostCompanyNote error', { msg, err })
        }
        setNotePostError(msg)
        return false
      } finally {
        setNotePosting(false)
      }
    },
    [pushToast, refreshCompanyNotes, selectedId],
  )

  async function onDocumentFilesSelected(fileList: FileList | null) {
    if (!fileList?.length || !canUploadDocuments || selectedId == null) return
    const files = Array.from(fileList)
    setUploadingDocuments(true)
    try {
      await uploadCompanyDocuments(selectedId, files)
      pushToast({
        title: 'Document uploaded',
        description:
          files.length === 1
            ? files[0].name
            : `${files.length} files uploaded`,
      })

      if (companyAuthUserId) {
        const res = await listCompanyDocuments(selectedId, companyAuthUserId)
        const items = Array.isArray(res.items) ? res.items : []
        setDetail((prev) => (prev ? { ...prev, documents: items } : prev))
        setClients((prev) =>
          prev.map((c) =>
            c.company_id === selectedId ? { ...c, documents: items } : c,
          ),
        )
      } else {
        await loadClientPanel()
      }
    } catch (err: unknown) {
      pushToast({
        title: 'Upload failed',
        description:
          (err as { message?: string })?.message ?? 'Could not upload document',
        duration: 10_000,
      })
    } finally {
      setUploadingDocuments(false)
      if (documentFileInputRef.current) documentFileInputRef.current.value = ''
    }
  }

  const profileFields = useMemo(() => {
    const d = detail
    const fields: { label: string; value: string; href?: string }[] = []
    const add = (label: string, value?: string | null, href?: string) => {
      const v = value?.trim()
      if (v) fields.push({ label, value: v, href })
    }
    add('Industry', d?.industry)
    add('Company size', d?.company_size)
    add('Country', d?.company_country)
    const phone = d?.phone_number?.trim()
    if (phone) {
      add('Phone', phone, `tel:${phone.replace(/\s/g, '')}`)
    }
    add('Email', d?.company_email, d?.company_email ? `mailto:${d.company_email.trim()}` : undefined)
    const site = d?.website?.trim()
    if (site) {
      const href = site.startsWith('http') ? site : `https://${site}`
      add('Website', site, href)
    }
    return fields
  }, [detail])

  const phoneDisplay = detail?.phone_number?.trim() || null

  const displayName =
    detail?.company_name?.trim() || selectedClient?.company_name?.trim() || 'Client'
  const isActive = detail != null ? companyIsActive(detail) : true

  if (!isDetailView) {
    return (
      <div className="clients-hub">
        <div className="clients-hub__toolbar">
          <div>
            <h2 className="clients-hub__title">Your clients</h2>
            <p className="clients-hub__subtitle">
              Browse companies in your portfolio and open a profile for full context.
            </p>
          </div>
          <div className="clients-hub__search-wrap">
            <Search className="clients-hub__search-icon" aria-hidden />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name…"
            />
          </div>
        </div>

        {listLoading ? (
          <div className="clients-hub__state">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--text-muted)]" />
            <span className="text-sm text-[var(--text-muted)]">Loading clients…</span>
          </div>
        ) : listError ? (
          <div className="admin-message admin-message--error">{listError}</div>
        ) : filteredClients.length === 0 ? (
          <div className="clients-hub__state">
            <Building2 className="h-9 w-9 text-[var(--text-muted)]" aria-hidden />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {search.trim() ? 'No matching clients' : 'No clients yet'}
            </p>
            <p className="text-sm text-[var(--text-muted)]">
              {search.trim()
                ? 'Try a different search term.'
                : 'Companies will show up here once they are added to your account.'}
            </p>
          </div>
        ) : (
          <div className="clients-table-wrap">
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Open jobs</th>
                  <th>Status</th>
                  <th className="clients-table__th-view" aria-label="View" />
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((c) => {
                  const jobsKey = c.company_name.trim().toLowerCase()
                  const openJobs = openJobsByClientName[jobsKey]
                  const active = c.is_active !== false
                  return (
                    <tr
                      key={c.company_id}
                      className="clients-table__row"
                      onClick={() => navigate(`/clients/${c.company_id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          navigate(`/clients/${c.company_id}`)
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`View ${c.company_name}`}
                    >
                      <td>
                        <div className="clients-table__company">
                          <Avatar
                            name={c.company_name}
                            id={c.company_uuid ?? c.company_id}
                            size="sm"
                          />
                          <span className="clients-table__company-name">{c.company_name}</span>
                        </div>
                      </td>
                      <td>
                        <span className="clients-table__email" title={c.company_email ?? undefined}>
                          {c.company_email?.trim() || '—'}
                        </span>
                      </td>
                      <td>
                        <span className="clients-table__jobs">
                          {openJobs != null ? openJobs : '—'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={cn(
                            'clients-table__status',
                            active
                              ? 'clients-table__status--active'
                              : 'clients-table__status--inactive',
                          )}
                        >
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="clients-table__view-cell">
                        <span className="clients-table__view-btn" aria-hidden>
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="clients-hub">
      <button
        type="button"
        className="clients-hub-detail__back"
        onClick={() => navigate('/clients')}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        All clients
      </button>

      <div className="clients-hub-hero">
        <div className="clients-hub-hero__inner">
          <div className="clients-hub-hero__identity">
            {detailLoading && !selectedClient ? (
              <Loader2 className="h-10 w-10 animate-spin text-[var(--text-muted)]" />
            ) : (
              <>
                <Avatar
                  name={displayName}
                  id={selectedClient?.company_uuid ?? selectedId ?? displayName}
                  size="2xl"
                />
                <div className="min-w-0">
                  <h1 className="clients-hub-hero__name">{displayName}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'clients-hub-badge',
                        isActive ? 'clients-hub-badge--success' : 'clients-hub-badge--muted',
                      )}
                    >
                      {isActive ? 'Active client' : 'Inactive'}
                    </span>
                    {detail?.industry?.trim() ? (
                      <span className="clients-hub-badge clients-hub-badge--muted">
                        {detail.industry.trim()}
                      </span>
                    ) : null}
                  </div>
                  {phoneDisplay ? (
                    <a
                      href={`tel:${phoneDisplay.replace(/\s/g, '')}`}
                      className="clients-hub-hero__phone"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {phoneDisplay}
                    </a>
                  ) : null}
                </div>
              </>
            )}
          </div>
          <div className="clients-hub-hero__actions">
            <Button variant="secondary" size="sm" onClick={() => navigate('/jobs')}>
              <Briefcase className="h-4 w-4" aria-hidden />
              Jobs
            </Button>
            {role === 'admin' ? (
              <Link to="/admin/companies">
                <Button variant="secondary" size="sm" type="button">
                  Manage
                </Button>
              </Link>
            ) : null}
          </div>
        </div>

        <div className="clients-hub-stats">
          <div className="clients-hub-stat">
            <span className="clients-hub-stat__value">
              {openJobsCount ?? '—'}
            </span>
            <span className="clients-hub-stat__label">Open jobs</span>
          </div>
          <div className="clients-hub-stat">
            <span className="clients-hub-stat__value">
              {membersLoading ? '…' : contacts.length}
            </span>
            <span className="clients-hub-stat__label">Company members</span>
          </div>
          <div className="clients-hub-stat">
            <span className="clients-hub-stat__value">
              {clientDocuments.length}
            </span>
            <span className="clients-hub-stat__label">Documents</span>
          </div>
          <div className="clients-hub-stat">
            <span className="clients-hub-stat__value">
              {hiredLoading ? '…' : hiredCandidates.length}
            </span>
            <span className="clients-hub-stat__label">Hired candidates</span>
          </div>
          <div className="clients-hub-stat">
            <span className="clients-hub-stat__value">
              {notesLoading ? '…' : companyNotes.length}
            </span>
            <span className="clients-hub-stat__label">Notes</span>
          </div>
        </div>
      </div>

      <div className="clients-hub-tabs-bar">
        <div
          className="segmented-control"
          role="tablist"
          aria-label="Client sections"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            const count =
              tab.id === 'contacts'
                ? contacts.length
                : tab.id === 'documents'
                  ? clientDocuments.length
                  : tab.id === 'hired'
                    ? hiredCandidates.length
                    : tab.id === 'notes'
                      ? companyNotes.length
                      : 0
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-active={isActive}
                className="segmented-control__item"
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon className="segmented-control__item-icon" aria-hidden />
                <span>{tab.label}</span>
                {count > 0 ? (
                  <span className="segmented-control__count">{count}</span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="clients-hub-panel">
          <h3 className="clients-hub-panel__title">Company profile</h3>
          {detailLoading ? (
            <p className="text-sm text-[var(--text-muted)]">Loading profile…</p>
          ) : profileFields.length === 0 ? (
            <div className="clients-hub-empty">
              <Building2 className="h-8 w-8 text-[var(--text-muted)]" aria-hidden />
              <p className="clients-hub-empty__title">No profile details</p>
              <p className="clients-hub-empty__sub">
                {role === 'recruiter'
                  ? 'Ask an admin to complete this company profile.'
                  : 'Edit the company in Management to add industry, website, and more.'}
              </p>
            </div>
          ) : (
            <div className="clients-hub-info-grid">
              {profileFields.map((f) => (
                <div key={f.label} className="clients-hub-info-item">
                  <div className="clients-hub-info-item__label">{f.label}</div>
                  <div className="clients-hub-info-item__value">
                    {f.href ? (
                      <a
                        href={f.href}
                        target={f.label === 'Website' ? '_blank' : undefined}
                        rel={f.label === 'Website' ? 'noreferrer' : undefined}
                      >
                        {f.value}
                      </a>
                    ) : (
                      f.value
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'contacts' && (
        <div className="clients-hub-panel">
          <h3 className="clients-hub-panel__title">Company members</h3>
          {membersLoading ? (
            <p className="text-sm text-[var(--text-muted)]">Loading company members…</p>
          ) : contacts.length === 0 ? (
            <div className="clients-hub-empty">
              <Users className="h-8 w-8 text-[var(--text-muted)]" aria-hidden />
              <p className="clients-hub-empty__title">No company members yet</p>
              <p className="clients-hub-empty__sub">
                Add company members from Companies management to list stakeholders here.
              </p>
            </div>
          ) : (
            <ul className="clients-hub-contacts">
              {contacts.map((c) => (
                <li key={c.id} className="clients-hub-contact">
                  <Avatar name={c.name} id={c.id} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="clients-hub-contact__name">{c.name}</div>
                    <div className="clients-hub-contact__role">
                      {c.role}
                      {c.country ? ` · ${c.country}` : ''}
                    </div>
                    {c.email ? (
                      <a href={`mailto:${c.email}`} className="clients-hub-contact__email">
                        {c.email}
                      </a>
                    ) : null}
                  </div>
                  {c.kind === 'owner' ? (
                    <span className="clients-hub-badge">Owner</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="clients-hub-panel">
          <div className="clients-hub-panel__header">
            <h3 className="clients-hub-panel__title">
              Key documents
              {clientDocuments.length > 0 ? (
                <span className="clients-hub-panel__count">
                  {clientDocuments.length}
                </span>
              ) : null}
            </h3>
            {canUploadDocuments ? (
              <>
                <input
                  ref={documentFileInputRef}
                  type="file"
                  multiple
                  className="sr-only"
                  aria-hidden
                  onChange={(e) => void onDocumentFilesSelected(e.target.files)}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={uploadingDocuments || detailLoading}
                  onClick={() => documentFileInputRef.current?.click()}
                >
                  {uploadingDocuments ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden />
                  )}
                  {uploadingDocuments ? 'Uploading…' : 'Add document'}
                </Button>
              </>
            ) : null}
          </div>
          <ClientDocumentsList documents={clientDocuments} />
        </div>
      )}

      {activeTab === 'hired' && (
        <div className="clients-hub-panel">
          <h3 className="clients-hub-panel__title">
            Hired candidates
            {hiredCandidates.length > 0 ? (
              <span className="clients-hub-panel__count">{hiredCandidates.length}</span>
            ) : null}
          </h3>
          {hiredLoading ? (
            <p className="text-sm text-[var(--text-muted)]">Loading hired candidates…</p>
          ) : hiredError ? (
            <div className="admin-message admin-message--error">{hiredError}</div>
          ) : hiredCandidates.length === 0 ? (
            <div className="clients-hub-empty">
              <UserCheck className="h-8 w-8 text-[var(--text-muted)]" aria-hidden />
              <p className="clients-hub-empty__title">No hired candidates yet</p>
              <p className="clients-hub-empty__sub">
                Candidates marked as hired on this company&apos;s jobs will appear here.
              </p>
            </div>
          ) : (
            <ul className="clients-hub-hired">
              {hiredCandidates.map((c) => (
                <li key={`${c.candidate_id}-${c.job_id}`} className="clients-hub-hired__item">
                  <button
                    type="button"
                    className="clients-hub-hired__row"
                    onClick={() => navigate(`/candidates/${c.candidate_id}`)}
                  >
                    <Avatar name={c.name} id={c.candidate_id} size="md" />
                    <div className="clients-hub-hired__main min-w-0 flex-1">
                      <div className="clients-hub-hired__name">{c.name}</div>
                      <div className="clients-hub-hired__job">{c.job_ad_title}</div>
                    </div>
                    <span className="candidate-row-status-pill candidate-row-status-pill--hired">
                      {c.candidate_status?.trim()
                        ? formatPipelineStageLabel(c.candidate_status)
                        : 'Hired'}
                    </span>
                    <ChevronRight
                      className="clients-hub-hired__chevron h-4 w-4 shrink-0"
                      aria-hidden
                    />
                  </button>
                  <DeleteCandidateFromJobButton
                    candidateId={c.candidate_id}
                    jobId={c.job_id}
                    candidateName={c.name}
                    onDeleted={() => {
                      setHiredCandidates((prev) =>
                        prev.filter(
                          (row) =>
                            !(
                              row.candidate_id === c.candidate_id &&
                              row.job_id === c.job_id
                            ),
                        ),
                      )
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'notes' && (
        <div className="clients-hub-panel">
          <ClientCompanyNotesPanel
            notes={companyNotes}
            loading={notesLoading}
            error={notesError}
            posting={notePosting}
            postError={notePostError}
            onClearPostError={() => setNotePostError(null)}
            onPost={handlePostCompanyNote}
          />
        </div>
      )}
    </div>
  )
}
