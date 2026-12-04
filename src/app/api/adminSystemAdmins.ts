import { apiJson } from './client'

export type SystemAdminListItem = {
  auth_user_id: string
  name: string
  email: string
}

export type UpdateSystemAdminBody = {
  name?: string
  password?: string
}

export type CreateSystemAdminBody = {
  name: string
  email: string
  password: string
}

function normalizeSystemAdmin(item: unknown): SystemAdminListItem | null {
  if (!item || typeof item !== 'object') return null
  const o = item as Record<string, unknown>
  const authUserId =
    typeof o.auth_user_id === 'string'
      ? o.auth_user_id
      : typeof o.authUserId === 'string'
        ? o.authUserId
        : ''
  if (!authUserId.trim()) return null
  return {
    auth_user_id: authUserId,
    name: typeof o.name === 'string' ? o.name : '',
    email: typeof o.email === 'string' ? o.email : '',
  }
}

export function asSystemAdminArray(input: unknown): SystemAdminListItem[] {
  const raw = Array.isArray(input)
    ? input
    : input && typeof input === 'object' && Array.isArray((input as { items?: unknown }).items)
      ? (input as { items: unknown[] }).items
      : input && typeof input === 'object' && Array.isArray((input as { data?: unknown }).data)
        ? (input as { data: unknown[] }).data
        : []

  return raw.map(normalizeSystemAdmin).filter((x): x is SystemAdminListItem => x !== null)
}

export async function listSystemAdmins(): Promise<SystemAdminListItem[]> {
  const raw = await apiJson<unknown>('/admin/system-admins')
  return asSystemAdminArray(raw)
}

export async function getSystemAdmin(authUserId: string): Promise<SystemAdminListItem> {
  const raw = await apiJson<unknown>(`/admin/users/${encodeURIComponent(authUserId)}`)
  const normalized = normalizeSystemAdmin(raw)
  if (!normalized) {
    throw new Error('Invalid system admin response')
  }
  return normalized
}

export async function updateSystemAdmin(
  authUserId: string,
  body: UpdateSystemAdminBody,
): Promise<SystemAdminListItem> {
  const raw = await apiJson<unknown>(`/admin/users/${encodeURIComponent(authUserId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
  const normalized = normalizeSystemAdmin(raw)
  if (!normalized) {
    throw new Error('Invalid system admin response')
  }
  return normalized
}

export async function createSystemAdmin(body: CreateSystemAdminBody): Promise<unknown> {
  return apiJson<unknown>('/admin/system-admins', {
    method: 'POST',
    body: JSON.stringify({
      name: body.name.trim(),
      email: body.email.trim(),
      password: body.password,
    }),
  })
}

export async function deleteSystemAdmin(userId: string): Promise<SystemAdminListItem[]> {
  const raw = await apiJson<unknown>(`/admin/system-admins/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  })
  return asSystemAdminArray(raw)
}
