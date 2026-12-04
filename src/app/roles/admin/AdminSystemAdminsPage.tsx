import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createSystemAdmin,
  deleteSystemAdmin,
  getSystemAdmin,
  listSystemAdmins,
  updateSystemAdmin,
  type CreateSystemAdminBody,
  type SystemAdminListItem,
} from '../../api/adminSystemAdmins'
import { getFieldErrors } from '../../api/validation'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Input'
import { Modal } from '../../ui/Modal'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8

function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim())
}

function validatePassword(value: string, required: boolean): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return required ? 'Password is required' : null
  }
  if (trimmed.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
  }
  return null
}

export function AdminSystemAdminsPage() {
  const { user, patchUser } = useAuth()

  const [admins, setAdmins] = useState<SystemAdminListItem[]>([])
  const [adminsLoading, setAdminsLoading] = useState(true)
  const [adminsError, setAdminsError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [createBody, setCreateBody] = useState<CreateSystemAdminBody>({
    email: '',
    password: '',
    name: '',
  })
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<Record<string, string>>({})
  const [createTouched, setCreateTouched] = useState({
    name: false,
    email: false,
    password: false,
  })

  const [editOpen, setEditOpen] = useState(false)
  const [editAdminId, setEditAdminId] = useState<string | null>(null)
  const [editProfile, setEditProfile] = useState<SystemAdminListItem | null>(null)
  const [editLoading, setEditLoading] = useState(false)
  const [editName, setEditName] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [updateLoading, setUpdateLoading] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [updateFieldErrors, setUpdateFieldErrors] = useState<Record<string, string>>({})
  const [updateTouched, setUpdateTouched] = useState({ name: false, password: false })

  const [deleteTarget, setDeleteTarget] = useState<SystemAdminListItem | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const fetchAdmins = useCallback(async (): Promise<SystemAdminListItem[] | undefined> => {
    setAdminsLoading(true)
    setAdminsError(null)
    try {
      const list = await listSystemAdmins()
      const arr = Array.isArray(list) ? list : []
      setAdmins(arr)
      return arr
    } catch (e) {
      setAdminsError((e as Error)?.message ?? 'Failed to load system admins')
      setAdmins([])
      return undefined
    } finally {
      setAdminsLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAdmins()
  }, [fetchAdmins])

  useEffect(() => {
    if (!flash) return
    const id = window.setTimeout(() => setFlash(null), 3000)
    return () => window.clearTimeout(id)
  }, [flash])

  const updatePasswordError = useMemo(() => {
    if (!updateTouched.password) return ''
    return validatePassword(editPassword, false) ?? ''
  }, [editPassword, updateTouched.password])

  const createPasswordError = useMemo(() => {
    if (!createTouched.password) return ''
    return validatePassword(createBody.password, true) ?? ''
  }, [createBody.password, createTouched.password])

  const createEmailError = useMemo(() => {
    if (!createTouched.email) return ''
    const trimmed = createBody.email.trim()
    if (!trimmed) return 'Email is required'
    if (!isValidEmail(trimmed)) return 'Enter a valid email address'
    return ''
  }, [createBody.email, createTouched.email])

  const createNameError = useMemo(() => {
    if (!createTouched.name) return ''
    if (!createBody.name.trim()) return 'Name is required'
    return ''
  }, [createBody.name, createTouched.name])

  const canCreate = useMemo(() => {
    return (
      createBody.name.trim().length > 0 &&
      isValidEmail(createBody.email) &&
      createBody.password.trim().length >= MIN_PASSWORD_LENGTH
    )
  }, [createBody])

  const editDirty = useMemo(() => {
    if (!editProfile) return false
    const nameChanged = editName.trim() !== (editProfile.name ?? '').trim()
    const passwordChanged = editPassword.trim().length > 0
    return nameChanged || passwordChanged
  }, [editName, editPassword, editProfile])

  function closeCreateModal() {
    setCreateOpen(false)
    setCreateError(null)
    setCreateFieldErrors({})
    setCreateTouched({ name: false, email: false, password: false })
    setCreateBody({ email: '', password: '', name: '' })
  }

  function closeEditModal() {
    setEditOpen(false)
    setEditAdminId(null)
    setEditProfile(null)
    setEditName('')
    setEditPassword('')
    setEditLoading(false)
    setUpdateLoading(false)
    setUpdateError(null)
    setUpdateFieldErrors({})
    setUpdateTouched({ name: false, password: false })
  }

  const openEditAdmin = useCallback(async (admin: SystemAdminListItem) => {
    setEditOpen(true)
    setEditAdminId(admin.auth_user_id)
    setEditProfile(null)
    setEditName(admin.name ?? '')
    setEditPassword('')
    setUpdateError(null)
    setUpdateFieldErrors({})
    setUpdateTouched({ name: false, password: false })
    setEditLoading(true)
    try {
      const detail = await getSystemAdmin(admin.auth_user_id)
      setEditProfile(detail)
      setEditName(detail.name ?? '')
    } catch (e) {
      setEditProfile(admin)
      setEditName(admin.name ?? '')
      setUpdateError((e as Error)?.message ?? 'Failed to load admin details')
    } finally {
      setEditLoading(false)
    }
  }, [])

  async function onUpdateAdmin() {
    setUpdateTouched({ name: true, password: true })

    const nextFieldErrors: Record<string, string> = {}
    if (!editName.trim()) nextFieldErrors.name = 'Name is required'

    const passwordError = validatePassword(editPassword, false)
    if (passwordError) nextFieldErrors.password = passwordError

    if (Object.keys(nextFieldErrors).length > 0) {
      setUpdateFieldErrors(nextFieldErrors)
      setUpdateError(null)
      return
    }

    if (!editProfile || !editAdminId) return

    const trimmedName = editName.trim()
    const trimmedPassword = editPassword.trim()
    const nameChanged = trimmedName !== (editProfile.name ?? '').trim()
    const passwordChanged = trimmedPassword.length > 0

    if (!nameChanged && !passwordChanged) {
      setUpdateError(null)
      return
    }

    const payload: { name?: string; password?: string } = {}
    if (nameChanged) payload.name = trimmedName
    if (passwordChanged) payload.password = trimmedPassword

    setUpdateLoading(true)
    setUpdateError(null)
    setUpdateFieldErrors({})
    try {
      const res = await updateSystemAdmin(editAdminId, payload)
      setEditProfile(res)
      setEditName(res.name ?? '')
      setEditPassword('')
      setUpdateTouched({ name: false, password: false })
      if (nameChanged && user?.id && user.id === editAdminId) {
        patchUser({ name: res.name })
      }
      setFlash(
        res.name.trim()
          ? `System admin "${res.name.trim()}" updated successfully.`
          : 'System admin updated successfully.',
      )
      closeEditModal()
      await fetchAdmins()
    } catch (e) {
      const fe = getFieldErrors(e)
      setUpdateFieldErrors(fe)
      setUpdateError((e as Error)?.message ?? 'Update failed')
    } finally {
      setUpdateLoading(false)
    }
  }

  async function onCreateSystemAdmin() {
    setCreateTouched({ name: true, email: true, password: true })

    const nextFieldErrors: Record<string, string> = {}
    if (!createBody.name.trim()) nextFieldErrors.name = 'Name is required'
    if (!createBody.email.trim()) {
      nextFieldErrors.email = 'Email is required'
    } else if (!isValidEmail(createBody.email)) {
      nextFieldErrors.email = 'Enter a valid email address'
    }
    const passwordError = validatePassword(createBody.password, true)
    if (passwordError) nextFieldErrors.password = passwordError

    if (Object.keys(nextFieldErrors).length > 0) {
      setCreateFieldErrors(nextFieldErrors)
      setCreateError(null)
      return
    }

    setCreateLoading(true)
    setCreateError(null)
    setCreateFieldErrors({})
    try {
      await createSystemAdmin(createBody)
      const createdName = createBody.name.trim()
      setFlash(
        createdName
          ? `System admin "${createdName}" created successfully.`
          : 'System admin created successfully.',
      )
      closeCreateModal()
      await fetchAdmins()
    } catch (e) {
      const fe = getFieldErrors(e)
      setCreateFieldErrors(fe)
      setCreateError((e as Error)?.message ?? 'Request failed')
    } finally {
      setCreateLoading(false)
    }
  }

  async function onConfirmDeleteAdmin() {
    if (!deleteTarget) return
    const id = deleteTarget.auth_user_id
    const label = deleteTarget.name?.trim() || deleteTarget.email?.trim() || 'System admin'
    setDeleteLoading(true)
    setDeleteError(null)
    try {
      await deleteSystemAdmin(id)
      setFlash(`System admin "${label}" was permanently deleted.`)
      setDeleteTarget(null)
      await fetchAdmins()
    } catch (e) {
      setDeleteError((e as Error)?.message ?? 'Failed to delete system admin')
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div className="admin-management-page space-y-5">
      <div className="admin-directory-shell">
        <div className="admin-directory-shell__header">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="admin-directory-shell__title">System Admins</h1>
              <span className="admin-directory-count-pill">{admins.length}</span>
            </div>
            <p className="admin-directory-shell__subtitle">
              Manage system administrators and keep your list updated.
            </p>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            Create system admin
          </Button>
        </div>

        {flash ? <div className="admin-message admin-message--success mb-3">{flash}</div> : null}

        {adminsLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading system admins…
          </div>
        ) : adminsError ? (
          <div className="admin-message admin-message--error">{adminsError}</div>
        ) : admins.length === 0 ? (
          <div className="kanban-empty-state py-10">
            <p className="text-sm text-[var(--text-muted)]">No system admins found</p>
          </div>
        ) : (
          <div className="admin-directory-list">
            <div className="admin-directory-list__head">System admins</div>
            <ul>
              {admins.map((admin) => {
                const isSelf = Boolean(user?.id && user.id === admin.auth_user_id)
                return (
                  <li key={admin.auth_user_id} className="admin-directory-row">
                    <div className="admin-directory-row__main">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="admin-directory-avatar">
                            {(admin.name?.trim()?.[0] ?? admin.email?.trim()?.[0] ?? '?').toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="truncate admin-directory-row__name">
                                {admin.name?.trim() || 'Unnamed admin'}
                              </span>
                              <span className="admin-directory-badge">System admin</span>
                              {isSelf ? (
                                <span className="admin-directory-badge admin-directory-badge--muted">
                                  You
                                </span>
                              ) : null}
                            </div>
                            <div className="admin-directory-row__meta truncate">
                              {admin.email?.trim() || '—'}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={deleteLoading}
                            onClick={() => void openEditAdmin(admin)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={deleteLoading || isSelf}
                            title={isSelf ? 'You cannot delete your own account' : undefined}
                            onClick={() => {
                              setDeleteError(null)
                              setDeleteTarget(admin)
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="Create System Admin"
        description="Add a new system administrator with name, email, and password."
        surface="form"
        footer={
          <>
            <Button type="button" variant="secondary" disabled={createLoading} onClick={closeCreateModal}>
              Cancel
            </Button>
            <Button disabled={!canCreate || createLoading} onClick={() => void onCreateSystemAdmin()}>
              {createLoading ? 'Creating…' : 'Create system admin'}
            </Button>
          </>
        }
      >
        <div className="form-panel">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name *">
              <Input
                value={createBody.name}
                onBlur={() => setCreateTouched((prev) => ({ ...prev, name: true }))}
                onChange={(e) => setCreateBody({ ...createBody, name: e.target.value })}
                placeholder="Enter full name"
              />
              {createFieldErrors.name || createNameError ? (
                <p className="mt-1 text-xs text-rose-400">
                  {createFieldErrors.name || createNameError}
                </p>
              ) : null}
            </Field>
            <Field label="Email *">
              <Input
                type="email"
                value={createBody.email}
                onBlur={() => setCreateTouched((prev) => ({ ...prev, email: true }))}
                onChange={(e) => setCreateBody({ ...createBody, email: e.target.value })}
                placeholder="Enter email address"
              />
              {createFieldErrors.email || createEmailError ? (
                <p className="mt-1 text-xs text-rose-400">
                  {createFieldErrors.email || createEmailError}
                </p>
              ) : null}
            </Field>
            <Field label="Password * (min 8 characters)" full>
              <Input
                type="password"
                autoComplete="new-password"
                value={createBody.password}
                onBlur={() => setCreateTouched((prev) => ({ ...prev, password: true }))}
                onChange={(e) => setCreateBody({ ...createBody, password: e.target.value })}
                placeholder="Enter password"
              />
              {createFieldErrors.password || createPasswordError ? (
                <p className="mt-1 text-xs text-rose-400">
                  {createFieldErrors.password || createPasswordError}
                </p>
              ) : null}
            </Field>
          </div>

          {createError ? (
            <div className="admin-message admin-message--error mt-3">{createError}</div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={editOpen}
        onClose={closeEditModal}
        title="Edit System Admin"
        description="Update name or password for this system administrator."
        surface="form"
        footer={
          <>
            <Button type="button" variant="secondary" disabled={updateLoading} onClick={closeEditModal}>
              Cancel
            </Button>
            <Button
              disabled={updateLoading || editLoading || !editDirty || !editProfile}
              onClick={() => void onUpdateAdmin()}
            >
              {updateLoading ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        {editLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading admin…
          </div>
        ) : editProfile ? (
          <div className="form-panel">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Name *">
                <Input
                  value={editName}
                  onBlur={() => setUpdateTouched((prev) => ({ ...prev, name: true }))}
                  onChange={(e) => {
                    setEditName(e.target.value)
                    if (updateError) setUpdateError(null)
                  }}
                  placeholder="Enter full name"
                />
                {updateFieldErrors.name || (updateTouched.name && !editName.trim()) ? (
                  <p className="mt-1 text-xs text-rose-400">
                    {updateFieldErrors.name ?? 'Name is required'}
                  </p>
                ) : null}
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={editProfile.email}
                  readOnly
                  disabled
                  placeholder="Email address"
                />
              </Field>
              <Field label="New password (optional, min 8 characters)" full>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={editPassword}
                  onBlur={() => setUpdateTouched((prev) => ({ ...prev, password: true }))}
                  onChange={(e) => {
                    setEditPassword(e.target.value)
                    if (updateError) setUpdateError(null)
                  }}
                  placeholder="Leave blank to keep current password"
                />
                {updateFieldErrors.password || updatePasswordError ? (
                  <p className="mt-1 text-xs text-rose-400">
                    {updateFieldErrors.password || updatePasswordError}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Leave blank to keep the current password.
                  </p>
                )}
              </Field>
            </div>

            {updateError ? (
              <div className="admin-message admin-message--error mt-3">{updateError}</div>
            ) : null}
          </div>
        ) : (
          <div className="admin-message admin-message--error">Failed to load admin details</div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (deleteLoading) return
          setDeleteTarget(null)
          setDeleteError(null)
        }}
        title="Delete system admin permanently?"
        description="This removes the system administrator from the system. This cannot be undone."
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
              <Button
                type="button"
                variant="danger"
                disabled={deleteLoading}
                onClick={() => void onConfirmDeleteAdmin()}
              >
                {deleteLoading ? 'Deleting…' : 'Delete permanently'}
              </Button>
            </>
          ) : null
        }
      >
        {deleteTarget ? (
          <div className="form-panel admin-delete-confirm">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Delete <span className="font-bold">{deleteTarget.name?.trim() || 'Unnamed admin'}</span>?
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              {deleteTarget.email?.trim() || deleteTarget.auth_user_id}
            </div>

            {deleteError ? (
              <div className="admin-message admin-message--error mt-3">{deleteError}</div>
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
