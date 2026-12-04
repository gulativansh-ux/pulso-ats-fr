import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  activateAdminCompany,
  companyIsActive,
  createAdminCompany,
  deactivateAdminCompany,
  deleteAdminCompany,
  detailToUpdateBody,
  getAdminCompany,
  getOwnerLoginAvailability,
  listAdminCompanies,
  type AdminCompanyListItem,
  type EditAdminCompanyForm,
  updateAdminCompany,
  type UpdateAdminCompanyBody,
} from '../../api/adminCompanies'
import { apiJson } from '../../api/client'
import { getFieldErrors } from '../../api/validation'
import { IS_PRODUCTION } from '../../config/appEnv'
import { COUNTRIES } from '../../data/countryCurrency'
// import { CompanyBenefitsPanel } from '../../shared/CompanyBenefitsPanel' // temporarily disabled: Company benefits
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { Modal } from '../../ui/Modal'
import { Select } from '../../ui/Select'
import { cn } from '../../ui/cn'

type Company = AdminCompanyListItem
type EditCompanyBody = EditAdminCompanyForm

type CompanyMember = {
  member_id: number
  auth_user_id?: string
  name: string
  contact_email?: string | null
  designation?: string
  country?: string
}

type CreateCompanyBody = {
  /** Owner login: either a valid email or a username (stored here; sent as `email` or `username` in FormData). */
  email: string
  password: string
  name: string
  company_name: string
  company_size: string
  company_country: string
  phone_number: string
  website: string
  industry: string
  /** Settable only on production builds; the API rejects it on staging. */
  is_test_company: boolean
}

/** Checkbox label on the create and edit forms (production builds only). */
const TEST_COMPANY_LABEL =
  'Test company (hide its jobs, job requests and candidates from admin and recruiter views)'

const OWNER_LOGIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OWNER_LOGIN_USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/
const OWNER_LOGIN_AVAIL_DEBOUNCE_MS = 450

function isValidOwnerLogin(value: string): boolean {
  const t = value.trim()
  if (!t) return false
  if (t.includes('@')) return OWNER_LOGIN_EMAIL_RE.test(t)
  return OWNER_LOGIN_USERNAME_RE.test(t)
}

type OwnerLoginAvailUi =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available'; field: string; value: string }
  | { status: 'unavailable'; field: string; value: string }
  | { status: 'error'; message: string }

function ownerLoginAvailMessage(kind: 'available' | 'unavailable', field: string): string {
  const isEmail = field === 'company_email'
  if (kind === 'available') {
    return isEmail ? 'This email address is available.' : 'This username is available.'
  }
  return isEmail ? 'This email address is already in use.' : 'This username is already taken.'
}

/** Same login the API last checked for (normalized case). */
function ownerLoginAvailMatchesCurrent(avail: OwnerLoginAvailUi, trimmedLogin: string): boolean {
  if (avail.status !== 'available' && avail.status !== 'unavailable') return false
  return avail.value.trim().toLowerCase() === trimmedLogin.trim().toLowerCase()
}

const MAX_COMPANY_LOGO_BYTES = 5 * 1024 * 1024
const LOGO_ACCEPT = '.jpg,.jpeg,.png,image/jpeg,image/png'

function isAllowedLogoFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') return true
  return file.type === 'image/jpeg' || file.type === 'image/png'
}

type CreateMemberBody = {
  email: string
  password: string
  name: string
  company_id: number
  designation: string
  country: string
}

type EditMemberBody = {
  name: string
  designation: string
  country: string
  /** Shown read-only; from API `contact_email`. */
  contact_email: string
  /** Empty = leave unchanged on server; if set, must be at least 8 characters. */
  password: string
}

function asMembersResponse(input: unknown): CompanyMember[] {
  const d: any = input as any

  if (Array.isArray(d) && d.length && Array.isArray(d[0]?.members)) return d[0].members as CompanyMember[]

  if (d && Array.isArray(d?.members)) return d.members as CompanyMember[]

  // Alternate: members array directly
  if (Array.isArray(d)) return d as CompanyMember[]

  return []
}

export function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [companiesLoading, setCompaniesLoading] = useState(false)
  const [companiesError, setCompaniesError] = useState<string | null>(null)

  const fetchCompanies = useCallback(async (): Promise<Company[] | undefined> => {
    setCompaniesLoading(true)
    setCompaniesError(null)
    try {
      const list = await listAdminCompanies()
      const arr = Array.isArray(list) ? list : []
      setCompanies(arr)
      return arr
    } catch (err: any) {
      setCompaniesError(err?.message ?? 'Failed to load companies')
      setCompanies([])
      return undefined
    } finally {
      setCompaniesLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCompanies()
  }, [fetchCompanies])

  const [body, setBody] = useState<CreateCompanyBody>({
    email: '',
    password: '',
    name: '',
    company_name: '',
    company_size: '',
    company_country: '',
    phone_number: '',
    website: '',
    industry: '',
    is_test_company: false,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [companyLogoFile, setCompanyLogoFile] = useState<File | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [logoInputKey, setLogoInputKey] = useState(0)
  const [ownerLoginAvail, setOwnerLoginAvail] = useState<OwnerLoginAvailUi>({ status: 'idle' })
  const ownerLoginAvailDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ownerLoginAvailAbortRef = useRef<AbortController | null>(null)

  const ownerLoginTrimmed = body.email.trim()
  const ownerLoginValid = useMemo(() => isValidOwnerLogin(body.email), [body.email])
  const ownerLoginTrimRef = useRef(ownerLoginTrimmed)
  ownerLoginTrimRef.current = ownerLoginTrimmed

  const runOwnerLoginAvailability = useCallback(async (raw: string) => {
    const t = raw.trim()
    if (!t || !isValidOwnerLogin(raw)) {
      if (ownerLoginAvailDebounceRef.current) {
        clearTimeout(ownerLoginAvailDebounceRef.current)
        ownerLoginAvailDebounceRef.current = null
      }
      ownerLoginAvailAbortRef.current?.abort()
      ownerLoginAvailAbortRef.current = null
      setOwnerLoginAvail({ status: 'idle' })
      return
    }
    ownerLoginAvailAbortRef.current?.abort()
    const ac = new AbortController()
    ownerLoginAvailAbortRef.current = ac
    setOwnerLoginAvail({ status: 'checking' })
    try {
      const res = await getOwnerLoginAvailability(t, { signal: ac.signal })
      if (ac.signal.aborted) return
      if (ownerLoginTrimRef.current.trim() !== t) return
      setOwnerLoginAvail(
        res.available
          ? { status: 'available', field: res.field, value: res.value }
          : { status: 'unavailable', field: res.field, value: res.value },
      )
    } catch (e: unknown) {
      if (ac.signal.aborted) return
      if (ownerLoginTrimRef.current.trim() !== t) return
      const err = e as { name?: string; message?: string }
      if (err?.name === 'AbortError') return
      setOwnerLoginAvail({
        status: 'error',
        message: typeof err?.message === 'string' && err.message.trim() ? err.message : 'Could not verify availability.',
      })
    }
  }, [])

  useEffect(() => {
    if (!createOpen) return
    const raw = body.email
    const trimmed = raw.trim()
    if (!trimmed || !isValidOwnerLogin(raw)) {
      if (ownerLoginAvailDebounceRef.current) {
        clearTimeout(ownerLoginAvailDebounceRef.current)
        ownerLoginAvailDebounceRef.current = null
      }
      ownerLoginAvailAbortRef.current?.abort()
      ownerLoginAvailAbortRef.current = null
      setOwnerLoginAvail({ status: 'idle' })
      return
    }
    setOwnerLoginAvail((prev) => {
      if (prev.status !== 'available' && prev.status !== 'unavailable') return prev
      return ownerLoginAvailMatchesCurrent(prev, trimmed) ? prev : { status: 'idle' }
    })
    if (ownerLoginAvailDebounceRef.current) {
      clearTimeout(ownerLoginAvailDebounceRef.current)
      ownerLoginAvailDebounceRef.current = null
    }
    ownerLoginAvailDebounceRef.current = setTimeout(() => {
      ownerLoginAvailDebounceRef.current = null
      void runOwnerLoginAvailability(trimmed)
    }, OWNER_LOGIN_AVAIL_DEBOUNCE_MS)
    return () => {
      if (ownerLoginAvailDebounceRef.current) {
        clearTimeout(ownerLoginAvailDebounceRef.current)
        ownerLoginAvailDebounceRef.current = null
      }
    }
  }, [body.email, createOpen, runOwnerLoginAvailability])

  useEffect(() => {
    if (!createOpen) {
      if (ownerLoginAvailDebounceRef.current) {
        clearTimeout(ownerLoginAvailDebounceRef.current)
        ownerLoginAvailDebounceRef.current = null
      }
      ownerLoginAvailAbortRef.current?.abort()
      ownerLoginAvailAbortRef.current = null
      setOwnerLoginAvail({ status: 'idle' })
    }
  }, [createOpen])

  const ownerLoginAvailabilityConfirmed = useMemo(() => {
    if (!ownerLoginTrimmed || !ownerLoginValid) return false
    if (ownerLoginAvail.status !== 'available') return false
    return ownerLoginAvailMatchesCurrent(ownerLoginAvail, ownerLoginTrimmed)
  }, [ownerLoginTrimmed, ownerLoginValid, ownerLoginAvail])

  const canSubmit = useMemo(
    () =>
      Boolean(
        ownerLoginTrimmed &&
          ownerLoginValid &&
          body.password.trim().length >= 8 &&
          body.company_name.trim() &&
          ownerLoginAvailabilityConfirmed,
      ),
    [ownerLoginTrimmed, ownerLoginValid, body.password, body.company_name, ownerLoginAvailabilityConfirmed],
  )
  const ownerLoginInlineError = useMemo(() => {
    if (!touched.email) return ''
    if (!ownerLoginTrimmed) return 'Email or username is required'
    if (!ownerLoginValid) {
      if (ownerLoginTrimmed.includes('@')) return 'Please enter a valid email address'
      return 'Username: 3–32 characters (letters, numbers, ., _, -)'
    }
    return ''
  }, [touched.email, ownerLoginTrimmed, ownerLoginValid])
  const companyInlineError =
    touched.company_name && !body.company_name.trim() ? 'Company name is required' : ''
  const passwordInlineError = useMemo(() => {
    if (!touched.password) return ''
    const trimmed = body.password.trim()
    if (!trimmed) return 'Password is required'
    if (trimmed.length < 8) return 'Password must be at least 8 characters'
    return ''
  }, [touched.password, body.password])

  const [expandedCompanyId, setExpandedCompanyId] = useState<number | null>(null)
  const [membersCompany, setMembersCompany] = useState<Company | null>(null)
  const [members, setMembers] = useState<CompanyMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [membersError, setMembersError] = useState<string | null>(null)
  const [membersSuccess, setMembersSuccess] = useState<string | null>(null)

  const [createMemberOpen, setCreateMemberOpen] = useState(false)
  const [createMemberBody, setCreateMemberBody] = useState<CreateMemberBody | null>(null)
  const [createMemberTouched, setCreateMemberTouched] = useState<Record<string, boolean>>({})
  const [createMemberLoading, setCreateMemberLoading] = useState(false)
  const [createMemberError, setCreateMemberError] = useState<string | null>(null)
  const [createMemberFieldErrors, setCreateMemberFieldErrors] = useState<Record<string, string>>({})

  const [editMemberId, setEditMemberId] = useState<number | null>(null)
  const [editBody, setEditBody] = useState<EditMemberBody | null>(null)
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const editMemberPasswordError = useMemo(() => {
    const t = editBody?.password.trim() ?? ''
    if (!t) return ''
    if (t.length < 8) return 'Password must be at least 8 characters'
    return ''
  }, [editBody?.password])

  const [deleteTarget, setDeleteTarget] = useState<CompanyMember | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [editCoOpen, setEditCoOpen] = useState(false)
  const [editCoId, setEditCoId] = useState<number | null>(null)
  const [editCoLoading, setEditCoLoading] = useState(false)
  const [editCoSaving, setEditCoSaving] = useState(false)
  const [editCoError, setEditCoError] = useState<string | null>(null)
  const [editCoBody, setEditCoBody] = useState<EditCompanyBody | null>(null)
  // Flag as loaded, so a save only sends is_test_company when the admin changed it.
  const [editCoLoadedTestCompany, setEditCoLoadedTestCompany] = useState(false)

  const [deleteCompanyTarget, setDeleteCompanyTarget] = useState<Company | null>(null)
  const [deleteCompanyLoading, setDeleteCompanyLoading] = useState(false)
  const [deleteCompanyError, setDeleteCompanyError] = useState<string | null>(null)
  const [companyToggleLoadingId, setCompanyToggleLoadingId] = useState<number | null>(null)
  const [companiesFlash, setCompaniesFlash] = useState<string | null>(null)
  // const [benefitsCompany, setBenefitsCompany] = useState<Company | null>(null) // temporarily disabled: Company benefits

  const openEditCompany = useCallback(async (c: Company) => {
    setEditCoOpen(true)
    setEditCoId(c.company_id)
    setEditCoError(null)
    setEditCoBody(null)
    setEditCoLoading(true)
    try {
      const d = await getAdminCompany(c.company_id)
      const loaded = detailToUpdateBody(d)
      setEditCoLoadedTestCompany(loaded.is_test_company === true)
      setEditCoBody(loaded)
    } catch (e: any) {
      setEditCoError(e?.message ?? 'Failed to load company')
    } finally {
      setEditCoLoading(false)
    }
  }, [])

  async function onSaveEditCompany() {
    if (editCoId == null || !editCoBody?.company_name?.trim()) return
    setEditCoSaving(true)
    setEditCoError(null)
    try {
      const b = editCoBody
      const payload: UpdateAdminCompanyBody = {
        company_name: b.company_name.trim(),
        company_size: b.company_size?.trim() ?? '',
        company_country: b.company_country?.trim() ?? '',
        phone_number: b.phone_number?.trim() ?? '',
        website: b.website?.trim() ?? '',
        industry: b.industry?.trim() ?? '',
        password: b.password?.trim() ? b.password : undefined,
        // The API rejects is_test_company outside production, so it goes only when changed
        // (the checkbox exists only on production builds).
        ...(b.is_test_company !== editCoLoadedTestCompany
          ? { is_test_company: b.is_test_company === true }
          : {}),
      }
      await updateAdminCompany(editCoId, payload)
      setCompaniesFlash('Company updated.')
      setEditCoOpen(false)
      setEditCoId(null)
      setEditCoBody(null)
      await fetchCompanies()
    } catch (e: any) {
      setEditCoError(e?.message ?? 'Failed to save')
    } finally {
      setEditCoSaving(false)
    }
  }

  async function onToggleCompanyActive(c: Company) {
    const active = companyIsActive(c)
    setCompanyToggleLoadingId(c.company_id)
    setCompaniesError(null)
    try {
      if (active) await deactivateAdminCompany(c.company_id)
      else await activateAdminCompany(c.company_id)
      setCompaniesFlash(active ? 'Company deactivated.' : 'Company activated.')
      const nextList = await fetchCompanies()
      if (membersCompany && nextList) {
        const next = nextList.find((x) => x.company_id === membersCompany.company_id)
        if (next) setMembersCompany(next)
      }
    } catch (e: any) {
      setCompaniesError(e?.message ?? 'Failed to update company status')
    } finally {
      setCompanyToggleLoadingId(null)
    }
  }

  async function onConfirmDeleteCompany() {
    if (!deleteCompanyTarget) return
    const id = deleteCompanyTarget.company_id
    const label = deleteCompanyTarget.company_name
    setDeleteCompanyLoading(true)
    setDeleteCompanyError(null)
    try {
      await deleteAdminCompany(id)
      setCompaniesFlash(`Company "${label}" was permanently deleted.`)
      setDeleteCompanyTarget(null)
      if (expandedCompanyId === id) {
        setExpandedCompanyId(null)
        setMembersCompany(null)
        setMembers([])
        setMembersError(null)
        setMembersSuccess(null)
      }
      await fetchCompanies()
    } catch (e: any) {
      setDeleteCompanyError(e?.message ?? 'Failed to delete company')
    } finally {
      setDeleteCompanyLoading(false)
    }
  }

  const fetchMembers = useCallback(async (companyId: number) => {
    setMembersLoading(true)
    setMembersError(null)
    try {
      const res = await apiJson<unknown>(`/admin/company-members?company_id=${encodeURIComponent(String(companyId))}`)
      setMembers(asMembersResponse(res))
    } catch (e: any) {
      setMembers([])
      setMembersError(e?.message ?? 'Failed to load members')
    } finally {
      setMembersLoading(false)
    }
  }, [])

  const openMembers = useCallback(
    async (c: Company) => {
      setMembersCompany(c)
      setMembersSuccess(null)
      setCreateMemberOpen(false)
      setCreateMemberBody(null)
      setCreateMemberTouched({})
      setCreateMemberLoading(false)
      setCreateMemberError(null)
      setCreateMemberFieldErrors({})
      setEditMemberId(null)
      setEditBody(null)
      setEditLoading(false)
      setEditError(null)
      setDeleteTarget(null)
      setDeleteLoading(false)
      setDeleteError(null)
      await fetchMembers(c.company_id)
    },
    [fetchMembers],
  )

  useEffect(() => {
    if (!membersSuccess) return
    const id = window.setTimeout(() => setMembersSuccess(null), 3000)
    return () => window.clearTimeout(id)
  }, [membersSuccess])

  useEffect(() => {
    if (!successMessage) return
    const id = window.setTimeout(() => setSuccessMessage(null), 3000)
    return () => window.clearTimeout(id)
  }, [successMessage])

  useEffect(() => {
    if (!companiesFlash) return
    const id = window.setTimeout(() => setCompaniesFlash(null), 3000)
    return () => window.clearTimeout(id)
  }, [companiesFlash])

  const createMemberCanSubmit = useMemo(() => {
    if (!createMemberBody) return false
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createMemberBody.email.trim())
    return Boolean(
      createMemberBody.email.trim() &&
        emailOk &&
        createMemberBody.password.trim().length >= 8 &&
        createMemberBody.name.trim(),
    )
  }, [createMemberBody])

  async function onCreateMember() {
    if (!createMemberBody) return
    setCreateMemberTouched((prev) => ({ ...prev, email: true, password: true, name: true }))
    if (!createMemberCanSubmit) return
    setCreateMemberLoading(true)
    setCreateMemberError(null)
    setCreateMemberFieldErrors({})
    setMembersSuccess(null)
    try {
      await apiJson<unknown>('/admin/company-members', {
        method: 'POST',
        body: JSON.stringify({
          email: createMemberBody.email.trim(),
          password: createMemberBody.password,
          name: createMemberBody.name.trim(),
          company_id: createMemberBody.company_id,
          designation: createMemberBody.designation.trim(),
          country: createMemberBody.country.trim(),
        }),
      })
      setMembersSuccess(`Member "${createMemberBody.name.trim()}" added successfully.`)
      setCreateMemberOpen(false)
      setCreateMemberBody(null)
      setCreateMemberTouched({})
      if (membersCompany) await fetchMembers(membersCompany.company_id)
    } catch (e) {
      setCreateMemberFieldErrors(getFieldErrors(e))
      setCreateMemberError((e as any)?.message ?? 'Request failed')
    } finally {
      setCreateMemberLoading(false)
    }
  }

  async function onStartEdit(m: CompanyMember) {
    setEditError(null)
    setEditMemberId(m.member_id)
    setEditBody({
      name: m.name ?? '',
      designation: m.designation ?? '',
      country: m.country ?? '',
      contact_email: (m.contact_email ?? '').trim(),
      password: '',
    })
  }

  async function onSaveEdit() {
    if (editMemberId == null || !editBody) return
    const pwdTrim = editBody.password.trim()
    if (pwdTrim.length > 0 && pwdTrim.length < 8) {
      setEditError('Password must be at least 8 characters.')
      return
    }
    setEditLoading(true)
    setEditError(null)
    setMembersSuccess(null)
    try {
      await apiJson<unknown>(`/admin/company-members/${encodeURIComponent(String(editMemberId))}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editBody.name.trim(),
          designation: editBody.designation.trim(),
          country: editBody.country.trim(),
          password: pwdTrim.length >= 8 ? pwdTrim : '',
        }),
      })
      setMembersSuccess('Member updated.')
      setEditMemberId(null)
      setEditBody(null)
      if (membersCompany) await fetchMembers(membersCompany.company_id)
    } catch (e: any) {
      setEditError(e?.message ?? 'Failed to update member')
    } finally {
      setEditLoading(false)
    }
  }

  async function onConfirmDelete() {
    if (!deleteTarget) return
    setDeleteLoading(true)
    setDeleteError(null)
    setMembersSuccess(null)
    try {
      await apiJson<unknown>(`/admin/company-members/${encodeURIComponent(String(deleteTarget.member_id))}`, {
        method: 'DELETE',
      })
      setMembersSuccess(`Member "${deleteTarget.name}" deleted.`)
      setDeleteTarget(null)
      if (membersCompany) await fetchMembers(membersCompany.company_id)
    } catch (e: any) {
      setDeleteError(e?.message ?? 'Failed to delete member')
    } finally {
      setDeleteLoading(false)
    }
  }

  function handleCompanyLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null
    setLogoError(null)
    if (!file) {
      setCompanyLogoFile(null)
      return
    }
    if (!isAllowedLogoFile(file)) {
      setLogoError('Only JPG, JPEG, or PNG images are allowed.')
      setCompanyLogoFile(null)
      e.target.value = ''
      return
    }
    if (file.size > MAX_COMPANY_LOGO_BYTES) {
      setLogoError('Logo must be 5 MB or smaller.')
      setCompanyLogoFile(null)
      e.target.value = ''
      return
    }
    setCompanyLogoFile(file)
  }

  function closeCreateModal() {
    if (ownerLoginAvailDebounceRef.current) {
      clearTimeout(ownerLoginAvailDebounceRef.current)
      ownerLoginAvailDebounceRef.current = null
    }
    ownerLoginAvailAbortRef.current?.abort()
    ownerLoginAvailAbortRef.current = null
    setOwnerLoginAvail({ status: 'idle' })
    setCreateOpen(false)
    setCompanyLogoFile(null)
    setLogoError(null)
    setLogoInputKey((k) => k + 1)
  }

  async function onSubmit() {
    setTouched((prev) => ({ ...prev, email: true, password: true, company_name: true }))
    if (!ownerLoginTrimmed || !body.company_name.trim() || !ownerLoginValid || body.password.trim().length < 8) return
    if (!ownerLoginAvailabilityConfirmed) {
      setError(
        ownerLoginAvail.status === 'unavailable' && ownerLoginAvailMatchesCurrent(ownerLoginAvail, ownerLoginTrimmed)
          ? 'This email or username is already in use. Choose another before creating the company.'
          : 'Wait until this email or username shows as available before creating the company.',
      )
      return
    }
    setLoading(true)
    setError(null)
    setFieldErrors({})
    setSuccessMessage(null)
    setLogoError(null)
    try {
      const fd = new FormData()
      if (ownerLoginTrimmed.includes('@')) {
        fd.append('email', ownerLoginTrimmed)
      } else {
        fd.append('username', ownerLoginTrimmed)
      }
      fd.append('name', body.name.trim())
      fd.append('owner_name', body.name.trim())
      fd.append('password', body.password)
      fd.append('company_name', body.company_name.trim())
      fd.append('company_size', body.company_size.trim())
      fd.append('company_country', body.company_country.trim())
      fd.append('phone_number', body.phone_number.trim())
      fd.append('website', body.website.trim())
      fd.append('industry', body.industry.trim())
      // Only when ticked: the API rejects the field outside production, and the
      // checkbox exists only on production builds.
      if (body.is_test_company) {
        fd.append('is_test_company', 'true')
      }
      if (companyLogoFile) {
        fd.append('company_logo', companyLogoFile, companyLogoFile.name)
      }
      await createAdminCompany(fd)
      setSuccessMessage(`Company "${body.company_name.trim()}" created successfully.`)
      setBody({
        email: '',
        password: '',
        name: '',
        company_name: '',
        company_size: '',
        company_country: '',
        phone_number: '',
        website: '',
        industry: '',
        is_test_company: false,
      })
      setCompanyLogoFile(null)
      setLogoInputKey((k) => k + 1)
      setTouched({})
      await fetchCompanies()
      setCreateOpen(false)
    } catch (e) {
      setFieldErrors(getFieldErrors(e))
      setError((e as any)?.message ?? 'Request failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-management-page space-y-5">
      <div className="admin-directory-shell">
        <div className="admin-directory-shell__header">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="admin-directory-shell__title">Companies</h1>
              <span className="admin-directory-count-pill">{companies.length}</span>
            </div>
            <p className="admin-directory-shell__subtitle">
              Manage company records and keep your list updated.
            </p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            Create company
          </Button>
        </div>

        {companiesFlash ? (
          <div className="admin-message admin-message--success mb-3">
            {companiesFlash}
          </div>
        ) : null}
        {companiesLoading ? (
          <div className="py-10 text-center text-sm text-[var(--text-muted)]">
            Loading companies…
          </div>
        ) : companiesError ? (
          <div className="admin-message admin-message--error">
            {companiesError}
          </div>
        ) : companies.length === 0 ? (
          <div className="kanban-empty-state py-10">
            <p className="text-sm text-[var(--text-muted)]">No companies found</p>
          </div>
        ) : (
          <div className="admin-directory-list">
            <div className="admin-directory-list__head">Companies</div>

            <ul>
              {companies.map((c) => {
                const isOpen = expandedCompanyId === c.company_id
                return (
                  <li key={c.company_id ?? c.company_uuid} className="admin-directory-row">
                    <div className="admin-directory-row__main">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
                        <button
                          type="button"
                          className="admin-directory-row-toggle"
                          onClick={async () => {
                              if (isOpen) {
                                setExpandedCompanyId(null)
                                setMembersCompany(null)
                                setMembers([])
                                setMembersError(null)
                                setMembersSuccess(null)
                                setCreateMemberOpen(false)
                                setCreateMemberBody(null)
                                setDeleteTarget(null)
                                setEditMemberId(null)
                                setEditBody(null)
                                return
                              }
                              setExpandedCompanyId(c.company_id)
                              await openMembers(c)
                            }}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="admin-directory-avatar">
                                {(c.company_name?.trim()?.[0] ?? '?').toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  <span className="truncate admin-directory-row__name">{c.company_name}</span>
                                  <span className="admin-directory-badge">Company admin</span>
                                  {c.is_test_company === true ? (
                                    <span
                                      className="admin-directory-badge admin-directory-badge--muted"
                                      title="Its jobs, job requests and candidates are hidden from admin and recruiter views on production"
                                    >
                                      Test
                                    </span>
                                  ) : null}
                                  {!companyIsActive(c) ? (
                                    <span className="admin-directory-badge admin-directory-badge--muted">
                                      Deactivated
                                    </span>
                                  ) : null}
                                </div>
                                <div className="admin-directory-row__meta truncate">
                                  {c.use_email === true && c.company_email?.trim() ? (
                                    <span title={c.company_email.trim()}>{c.company_email.trim()}</span>
                                  ) : c.use_email === false && c.login_username?.trim() ? (
                                    <span title={c.login_username.trim()}>{c.login_username.trim()}</span>
                                  ) : isOpen ? (
                                    'Members visible'
                                  ) : (
                                    'Click to expand'
                                  )}
                                </div>
                              </div>
                            </div>

                            <svg
                              width="18"
                              height="18"
                              viewBox="0 0 20 20"
                              fill="none"
                              className={cn(
                                'shrink-0 text-[var(--text-muted)] transition-transform',
                                isOpen && 'rotate-180',
                              )}
                              aria-hidden
                            >
                              <path
                                d="M5.5 7.75L10 12.25L14.5 7.75"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>

                          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={companyToggleLoadingId === c.company_id || deleteCompanyLoading}
                              onClick={(e) => {
                                e.stopPropagation()
                                void openEditCompany(c)
                              }}
                            >
                              Edit
                            </Button>
                            {/* temporarily disabled: Company benefits
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={companyToggleLoadingId === c.company_id || deleteCompanyLoading}
                              onClick={(e) => {
                                e.stopPropagation()
                                setBenefitsCompany(c)
                              }}
                            >
                              Benefits
                            </Button>
                            */}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={companyToggleLoadingId === c.company_id || deleteCompanyLoading}
                              onClick={(e) => {
                                e.stopPropagation()
                                void onToggleCompanyActive(c)
                              }}
                            >
                              {companyToggleLoadingId === c.company_id
                                ? '…'
                                : companyIsActive(c)
                                  ? 'Deactivate'
                                  : 'Activate'}
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={companyToggleLoadingId === c.company_id || deleteCompanyLoading}
                              onClick={(e) => {
                                e.stopPropagation()
                                setDeleteCompanyError(null)
                                setDeleteCompanyTarget(c)
                              }}
                            >
                              Delete
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                setExpandedCompanyId(c.company_id)
                                setMembersCompany(c)
                                setMembersSuccess(null)
                                setCreateMemberError(null)
                                setCreateMemberFieldErrors({})
                                setCreateMemberTouched({})
                                setCreateMemberOpen(true)
                                setCreateMemberBody({
                                  email: '',
                                  password: '',
                                  name: '',
                                  company_id: c.company_id,
                                  designation: '',
                                  country: '',
                                })
                                if (!isOpen) void openMembers(c)
                              }}
                            >
                              <span className="inline-flex items-center gap-2">
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 20 20"
                                  fill="none"
                                  className="text-[var(--text-secondary)]"
                                  aria-hidden
                                >
                                  <path
                                    d="M10 4.5V15.5M4.5 10H15.5"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                Add
                              </span>
                            </Button>
                          </div>
                        </div>
                      </div>

                      {isOpen ? (
                        <div className="admin-directory-expand">
                          {membersSuccess ? (
                            <div className="admin-message admin-message--success mb-3">
                              {membersSuccess}
                            </div>
                          ) : null}

                          {membersLoading ? (
                            <div className="py-8 text-center text-sm text-[var(--text-muted)]">
                              Loading members…
                            </div>
                          ) : membersError ? (
                            <div className="admin-message admin-message--error">
                              {membersError}
                            </div>
                          ) : members.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-3)] py-10 text-center">
                              <div className="text-sm font-semibold text-[var(--text-primary)]">No members yet</div>
                              <div className="mt-1 text-sm text-[var(--text-muted)]">
                                Use the <span className="font-semibold text-[var(--text-secondary)]">Add</span> button to create the first one.
                              </div>
                            </div>
                          ) : (
                            <div className="admin-directory-member-table">
                              <div className="admin-directory-member-table__head">
                                <div className="col-span-5">Member</div>
                                <div className="col-span-3">Designation</div>
                                <div className="col-span-2">Country</div>
                                <div className="col-span-2 text-right">Actions</div>
                              </div>
                              <ul>
                                {members.map((m) => {
                                  return (
                                    <li key={m.member_id} className="admin-directory-member-row">
                                        <div className="col-span-12 sm:col-span-5 min-w-0">
                                          <div className="flex min-w-0 items-center gap-3">
                                            <div className="admin-directory-avatar">
                                              {(m.name?.trim()?.[0] ??
                                                m.contact_email?.trim()?.[0] ??
                                                '?').toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                              <div className="truncate admin-directory-row__name">{m.name}</div>
                                              <div className="truncate admin-directory-row__meta">{m.contact_email ?? '—'}</div>
                                            </div>
                                          </div>
                                        </div>

                                        <div className="col-span-12 sm:col-span-3 text-sm text-[var(--text-secondary)]">
                                            {m.designation?.trim() ? m.designation : '—'}
                                        </div>

                                        <div className="col-span-12 sm:col-span-2 text-sm text-[var(--text-secondary)]">
                                            {m.country?.trim() ? m.country : '—'}
                                        </div>

                                        <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-2">
                                          <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => onStartEdit(m)}
                                            disabled={deleteLoading || editLoading}
                                          >
                                            Edit
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="danger"
                                            size="sm"
                                            onClick={() => {
                                              setDeleteError(null)
                                              setDeleteTarget(m)
                                            }}
                                            disabled={deleteLoading || editLoading}
                                          >
                                            Delete
                                          </Button>
                                        </div>
                                    </li>
                                  )
                                })}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      <Modal
        open={createMemberOpen && Boolean(createMemberBody)}
        onClose={() => {
          setCreateMemberOpen(false)
          setCreateMemberBody(null)
        }}
        title={membersCompany ? `Add member — ${membersCompany.company_name}` : 'Add member'}
        description="Create a member profile and login for this company."
        surface="form"
        contentClassName="max-w-2xl"
        footer={
          createMemberBody ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={createMemberLoading}
                onClick={() => {
                  setCreateMemberOpen(false)
                  setCreateMemberBody(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!createMemberCanSubmit || createMemberLoading}
                onClick={async () => {
                  await onCreateMember()
                  setCreateMemberOpen(false)
                  setCreateMemberBody(null)
                }}
              >
                {createMemberLoading ? 'Adding…' : 'Add member'}
              </Button>
            </>
          ) : null
        }
      >
        {createMemberBody ? (
          <div className="form-panel">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Email *">
                <Input
                  value={createMemberBody.email}
                  onBlur={() => setCreateMemberTouched((p) => ({ ...p, email: true }))}
                  onChange={(e) => setCreateMemberBody({ ...createMemberBody, email: e.target.value })}
                  placeholder="member@company.com"
                />
                {createMemberTouched.email && !createMemberBody.email.trim() ? (
                  <p className="mt-1 text-xs text-rose-600">Email is required</p>
                ) : null}
              </Field>
              <Field label="Password * (min 8 chars)">
                <Input
                  type="password"
                  value={createMemberBody.password}
                  onBlur={() => setCreateMemberTouched((p) => ({ ...p, password: true }))}
                  onChange={(e) => setCreateMemberBody({ ...createMemberBody, password: e.target.value })}
                  placeholder="••••••••"
                />
                {createMemberTouched.password &&
                createMemberBody.password.trim().length > 0 &&
                createMemberBody.password.trim().length < 8 ? (
                  <p className="mt-1 text-xs text-rose-600">Password must be at least 8 characters</p>
                ) : null}
                {createMemberTouched.password && !createMemberBody.password.trim() ? (
                  <p className="mt-1 text-xs text-rose-600">Password is required</p>
                ) : null}
              </Field>
              <Field label="Name *">
                <Input
                  value={createMemberBody.name}
                  onBlur={() => setCreateMemberTouched((p) => ({ ...p, name: true }))}
                  onChange={(e) => setCreateMemberBody({ ...createMemberBody, name: e.target.value })}
                  placeholder="e.g. Sara Ahmed"
                />
                {createMemberTouched.name && !createMemberBody.name.trim() ? (
                  <p className="mt-1 text-xs text-rose-600">Name is required</p>
                ) : null}
              </Field>
              <Field label="Designation">
                <Input
                  value={createMemberBody.designation}
                  onChange={(e) => setCreateMemberBody({ ...createMemberBody, designation: e.target.value })}
                  placeholder="e.g. HR Manager"
                />
              </Field>
              <Field label="Country">
                <Select
                  value={createMemberBody.country}
                  onChange={(e) => setCreateMemberBody({ ...createMemberBody, country: e.target.value })}
                >
                  <option value="">Select a country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {Object.keys(createMemberFieldErrors).length > 0 ? (
              <div className="admin-message--error-compact mt-3 space-y-1">
                {Object.entries(createMemberFieldErrors).map(([key, msg]) => (
                  <div key={key}>{msg}</div>
                ))}
              </div>
            ) : null}

            {createMemberError ? (
              <div className="admin-message admin-message--error mt-3">
                {createMemberError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (deleteLoading) return
          setDeleteTarget(null)
          setDeleteError(null)
        }}
        title="Delete member?"
        description="Deletes the member row and their login — they can no longer sign in."
        surface="form"
        contentClassName="max-w-md"
        footer={
          deleteTarget ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={deleteLoading}
                onClick={() => {
                  setDeleteTarget(null)
                  setDeleteError(null)
                }}
              >
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deleteLoading} onClick={onConfirmDelete}>
                {deleteLoading ? 'Deleting…' : 'Delete'}
              </Button>
            </>
          ) : null
        }
      >
        {deleteTarget ? (
          <div className="form-panel admin-delete-confirm">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Delete <span className="font-bold">{deleteTarget.name}</span>?
            </div>
            <div className="mt-1 text-sm text-[var(--text-muted)]">{deleteTarget.contact_email}</div>

            {deleteError ? (
              <div className="admin-message admin-message--error mt-3">
                {deleteError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={editMemberId != null && Boolean(editBody)}
        onClose={() => {
          setEditMemberId(null)
          setEditBody(null)
          setEditError(null)
        }}
        title="Edit member"
        description="Update member profile details."
        surface="form"
        contentClassName="max-w-2xl"
        footer={
          editBody ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={editLoading}
                onClick={() => {
                  setEditMemberId(null)
                  setEditBody(null)
                  setEditError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={editLoading || !editBody.name.trim() || Boolean(editMemberPasswordError)}
                onClick={onSaveEdit}
              >
                {editLoading ? 'Saving…' : 'Save changes'}
              </Button>
            </>
          ) : null
        }
      >
        {editBody ? (
          <div className="form-panel">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Name *">
                <Input
                  value={editBody.name}
                  onChange={(e) => setEditBody({ ...editBody, name: e.target.value })}
                  placeholder="e.g. Sara Khan"
                />
              </Field>
              <Field label="Designation">
                <Input
                  value={editBody.designation}
                  onChange={(e) => setEditBody({ ...editBody, designation: e.target.value })}
                  placeholder="e.g. Senior HR Manager"
                />
              </Field>
              <Field label="Country">
                <Select value={editBody.country} onChange={(e) => setEditBody({ ...editBody, country: e.target.value })}>
                  <option value="">Select a country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Contact email">
                <Input
                  type="email"
                  readOnly
                  tabIndex={-1}
                  value={editBody.contact_email}
                  title={editBody.contact_email || undefined}
                  className="cursor-default opacity-80"
                />
              </Field>
              <Field label="Update password (optional, min 8 characters)">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={editBody.password}
                  onChange={(e) => {
                    setEditBody({ ...editBody, password: e.target.value })
                    if (editError === 'Password must be at least 8 characters.') setEditError(null)
                  }}
                  placeholder="Leave blank to keep current password"
                  className="w-full max-w-[260px]"
                />
                {editMemberPasswordError ? (
                  <p className="mt-1 text-xs text-rose-600">{editMemberPasswordError}</p>
                ) : (
                  <p className="mt-1 max-w-[260px] text-xs text-[var(--text-muted)]">Leave blank to keep the current password.</p>
                )}
              </Field>
            </div>

            {editError ? (
              <div className="admin-message admin-message--error mt-3">
                {editError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="Create Company User"
        description="Add a new company. The owner signs in with an email address or a username."
        surface="form"
        contentClassName="max-w-3xl"
        footer={
          <>
            <Button type="button" variant="secondary" disabled={loading} onClick={closeCreateModal}>
              Cancel
            </Button>
            <Button disabled={!canSubmit || loading} onClick={onSubmit}>
              {loading ? 'Creating…' : 'Create company user'}
            </Button>
          </>
        }
      >
        {successMessage ? (
          <div className="admin-message admin-message--success mb-3">
            {successMessage}
          </div>
        ) : null}
        <div className="form-panel">
          <div className="space-y-4">
            <section className="space-y-3">
              <div className="admin-form-section-title">Owner info</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Owner name">
                  <Input value={body.name} onChange={(e) => setBody({ ...body, name: e.target.value })} placeholder="e.g. William Jackson" />
                </Field>
                <Field label="Email or username *">
                  <Input
                    type="text"
                    autoComplete="username"
                    value={body.email}
                    className={
                      !ownerLoginInlineError && ownerLoginAvail.status === 'available'
                        ? 'border-emerald-300 focus:border-emerald-400 focus:ring-emerald-400'
                        : !ownerLoginInlineError && ownerLoginAvail.status === 'unavailable'
                          ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-400'
                          : undefined
                    }
                    onBlur={(e) => {
                      setTouched((prev) => ({ ...prev, email: true }))
                      if (ownerLoginAvailDebounceRef.current) {
                        clearTimeout(ownerLoginAvailDebounceRef.current)
                        ownerLoginAvailDebounceRef.current = null
                      }
                      void runOwnerLoginAvailability(e.currentTarget.value)
                    }}
                    onChange={(e) => setBody({ ...body, email: e.target.value })}
                    placeholder="owner@company.com or janesmith"
                  />
                  {ownerLoginInlineError ? <p className="mt-1 text-xs text-rose-600">{ownerLoginInlineError}</p> : null}
                  {!ownerLoginInlineError && ownerLoginAvail.status === 'checking' ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                      Checking availability…
                    </p>
                  ) : null}
                  {!ownerLoginInlineError && ownerLoginAvail.status === 'available' ? (
                    <p className="mt-1 text-xs font-medium text-emerald-600">
                      {ownerLoginAvailMessage('available', ownerLoginAvail.field)}
                    </p>
                  ) : null}
                  {!ownerLoginInlineError && ownerLoginAvail.status === 'unavailable' ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {ownerLoginAvailMessage('unavailable', ownerLoginAvail.field)}
                    </p>
                  ) : null}
                  {!ownerLoginInlineError && ownerLoginAvail.status === 'error' ? (
                    <p className="mt-1 text-xs text-amber-700">{ownerLoginAvail.message}</p>
                  ) : null}
                </Field>
                <Field label="Password * (min 8 chars)">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={body.password}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                    onChange={(e) => setBody({ ...body, password: e.target.value })}
                    placeholder="••••••••"
                  />
                  {passwordInlineError ? <p className="mt-1 text-xs text-rose-600">{passwordInlineError}</p> : null}
                </Field>
              </div>
            </section>

            <section className="space-y-3">
              <div className="admin-form-section-title">Company info</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Company name *">
                  <Input
                    value={body.company_name}
                    onBlur={() => setTouched((prev) => ({ ...prev, company_name: true }))}
                    onChange={(e) => setBody({ ...body, company_name: e.target.value })}
                    placeholder="e.g. Meta Global"
                  />
                  {companyInlineError ? <p className="mt-1 text-xs text-rose-600">{companyInlineError}</p> : null}
                </Field>
                <Field label="Company size">
                  <Select
                    value={body.company_size}
                    onChange={(e) => setBody({ ...body, company_size: e.target.value })}
                  >
                    <option value="">Optional</option>
                    <option value="1-10">1-10</option>
                    <option value="11-50">11-50</option>
                    <option value="51-200">51-200</option>
                    <option value="201-500">201-500</option>
                    <option value="500+">500+</option>
                  </Select>
                </Field>
                <Field label="Industry">
                  <Input
                    value={body.industry}
                    onChange={(e) => setBody({ ...body, industry: e.target.value })}
                    placeholder="e.g. Software / Fintech"
                  />
                </Field>
                <Field label="Country">
                  <Select
                    value={body.company_country}
                    onChange={(e) => setBody({ ...body, company_country: e.target.value })}
                  >
                    <option value="">Select a country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Company logo" full>
                  <label className="admin-file-trigger">
                    <span className="admin-file-trigger__btn">Choose file</span>
                    <span className="truncate">
                      {companyLogoFile ? companyLogoFile.name : 'No file chosen'}
                    </span>
                    <input
                      key={logoInputKey}
                      type="file"
                      accept={LOGO_ACCEPT}
                      onChange={handleCompanyLogoChange}
                      className="sr-only"
                    />
                  </label>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">JPG, JPEG, or PNG. Max 5 MB.</p>
                  {logoError ? <p className="mt-1 text-xs text-rose-600">{logoError}</p> : null}
                </Field>
              </div>
            </section>

            <section className="space-y-3">
              <div className="admin-form-section-title">Contact info</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Phone">
                  <Input
                    value={body.phone_number}
                    onChange={(e) => setBody({ ...body, phone_number: e.target.value })}
                    placeholder="+92 3XX XXXXXXX"
                  />
                </Field>
                <Field label="Website">
                  <Input
                    value={body.website}
                    onChange={(e) => setBody({ ...body, website: e.target.value })}
                    placeholder="https://company.com"
                  />
                </Field>
              </div>
            </section>

            {IS_PRODUCTION ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={body.is_test_company}
                  onChange={(e) => setBody({ ...body, is_test_company: e.target.checked })}
                />
                {TEST_COMPANY_LABEL}
              </label>
            ) : null}
          </div>

          {Object.keys(fieldErrors).length > 0 ? (
            <div className="admin-message--error-compact mt-3 space-y-1">
              {Object.entries(fieldErrors).map(([key, msg]) => (
                <div key={key}>{msg}</div>
              ))}
            </div>
          ) : null}

          {error ? (
            <div className="admin-message admin-message--error mt-3">
              {error}
            </div>
          ) : null}
        </div>
      </Modal>

      {/* temporarily disabled: Company benefits
      <Modal
        open={Boolean(benefitsCompany)}
        onClose={() => setBenefitsCompany(null)}
        title={
          benefitsCompany
            ? `Benefits — ${benefitsCompany.company_name}`
            : 'Benefits'
        }
        description="View and update company benefits. Save replaces the full list."
        surface="form"
        contentClassName="max-w-3xl"
        footer={
          <Button
            type="button"
            variant="secondary"
            onClick={() => setBenefitsCompany(null)}
          >
            Close
          </Button>
        }
      >
        {benefitsCompany ? (
          <CompanyBenefitsPanel
            key={benefitsCompany.company_id}
            companyId={benefitsCompany.company_id}
            canEdit
            embedded
            title="Company benefits"
          />
        ) : null}
      </Modal>
      */}

      <Modal
        open={editCoOpen}
        onClose={() => {
          if (editCoSaving) return
          setEditCoOpen(false)
          setEditCoId(null)
          setEditCoBody(null)
          setEditCoError(null)
        }}
        title="Edit company"
        description="Sign-in email/username is shown for reference and cannot be edited here."
        surface="form"
        contentClassName="max-w-3xl"
        footer={
          editCoBody ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={editCoSaving}
                onClick={() => {
                  setEditCoOpen(false)
                  setEditCoId(null)
                  setEditCoBody(null)
                  setEditCoError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={editCoSaving || !editCoBody.company_name.trim()}
                onClick={() => void onSaveEditCompany()}
              >
                {editCoSaving ? 'Saving…' : 'Save changes'}
              </Button>
            </>
          ) : null
        }
      >
        {editCoLoading ? (
          <div className="form-panel py-10 text-center text-sm text-[var(--text-muted)]">
            Loading company…
          </div>
        ) : editCoBody ? (
          <div className="form-panel">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Company name *">
                <Input
                  value={editCoBody.company_name}
                  onChange={(e) => setEditCoBody({ ...editCoBody, company_name: e.target.value })}
                  placeholder="e.g. Meta Global"
                />
              </Field>
              <Field label="Company size">
                <Select
                  value={editCoBody.company_size ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, company_size: e.target.value })}
                >
                  <option value="">Optional</option>
                  <option value="1-10">1-10</option>
                  <option value="11-50">11-50</option>
                  <option value="51-200">51-200</option>
                  <option value="201-500">201-500</option>
                  <option value="500+">500+</option>
                </Select>
              </Field>
              {editCoBody.use_email === false ? (
                <Field label="Login username (read-only)" full>
                  <div className="input pointer-events-none opacity-70">
                    {editCoBody.login_username?.trim() || '—'}
                  </div>
                </Field>
              ) : (
                <Field label="Company email (read-only)" full>
                  <div className="input pointer-events-none opacity-70">
                    {editCoBody.company_email?.trim() || '—'}
                  </div>
                </Field>
              )}
              <Field label="Industry">
                <Input
                  value={editCoBody.industry ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, industry: e.target.value })}
                  placeholder="e.g. Software / Fintech"
                />
              </Field>
              <Field label="Country">
                <Select
                  value={editCoBody.company_country ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, company_country: e.target.value })}
                >
                  <option value="">Select a country</option>
                  {COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Phone">
                <Input
                  value={editCoBody.phone_number ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, phone_number: e.target.value })}
                  placeholder="+92 3XX XXXXXXX"
                />
              </Field>
              <Field label="Website">
                <Input
                  value={editCoBody.website ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, website: e.target.value })}
                  placeholder="https://company.com"
                />
              </Field>
              <Field label="New password (optional)">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={editCoBody.password ?? ''}
                  onChange={(e) => setEditCoBody({ ...editCoBody, password: e.target.value })}
                  placeholder="Leave blank to keep current password"
                />
              </Field>
            </div>

            {IS_PRODUCTION ? (
              <label className="mt-3 inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={editCoBody.is_test_company === true}
                  onChange={(e) => setEditCoBody({ ...editCoBody, is_test_company: e.target.checked })}
                />
                {TEST_COMPANY_LABEL}
              </label>
            ) : null}

            {editCoError ? (
              <div className="admin-message admin-message--error mt-3">
                {editCoError}
              </div>
            ) : null}
          </div>
        ) : editCoError ? (
          <div className="admin-message admin-message--error form-panel">{editCoError}</div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteCompanyTarget)}
        onClose={() => {
          if (deleteCompanyLoading) return
          setDeleteCompanyTarget(null)
          setDeleteCompanyError(null)
        }}
        title="Delete company permanently?"
        description="This removes the company record from the system. This cannot be undone."
        surface="form"
        contentClassName="max-w-md"
        footer={
          deleteCompanyTarget ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={deleteCompanyLoading}
                onClick={() => {
                  setDeleteCompanyTarget(null)
                  setDeleteCompanyError(null)
                }}
              >
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deleteCompanyLoading} onClick={() => void onConfirmDeleteCompany()}>
                {deleteCompanyLoading ? 'Deleting…' : 'Delete permanently'}
              </Button>
            </>
          ) : null
        }
      >
        {deleteCompanyTarget ? (
          <div className="form-panel admin-delete-confirm">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Delete <span className="font-bold">{deleteCompanyTarget.company_name}</span>?
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">Company ID {deleteCompanyTarget.company_id}</div>

            {deleteCompanyError ? (
              <div className="admin-message admin-message--error mt-3">
                {deleteCompanyError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function Field({
  label,
  children,
  full,
}: {
  label: string
  children: React.ReactNode
  full?: boolean
}) {
  return (
    <label className={full ? 'sm:col-span-2' : undefined}>
      <div className="form-field-label mb-1.5">{label}</div>
      {children}
    </label>
  )
}

