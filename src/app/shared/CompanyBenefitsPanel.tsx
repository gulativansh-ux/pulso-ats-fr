import {
  Banknote,
  CalendarDays,
  Gift,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Stethoscope,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  BENEFIT_COLOR_OPTIONS,
  BENEFIT_ICON_OPTIONS,
  MAX_COMPANY_BENEFITS,
  getCompanyBenefits,
  updateCompanyBenefits,
  type CompanyBenefitItem,
} from '../api/companyBenefits'
import { Button } from '../ui/Button'
import { Card, CardContent, CardHeader } from '../ui/Card'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { cn } from '../ui/cn'

type Accent =
  | 'emerald'
  | 'amber'
  | 'blue'
  | 'violet'
  | 'indigo'
  | 'sky'

function normalizeColor(color: string | null | undefined): Accent {
  const c = (color ?? 'emerald').trim().toLowerCase()
  if (
    c === 'emerald' ||
    c === 'amber' ||
    c === 'blue' ||
    c === 'violet' ||
    c === 'indigo' ||
    c === 'sky'
  ) {
    return c
  }
  if (c === 'green') return 'emerald'
  if (c === 'purple') return 'violet'
  if (c === 'orange' || c === 'yellow') return 'amber'
  return 'emerald'
}

function benefitIcon(icon: string | null | undefined) {
  switch ((icon ?? 'gift').trim().toLowerCase()) {
    case 'calendar':
      return CalendarDays
    case 'health':
    case 'sick':
    case 'stethoscope':
      return Stethoscope
    case 'cash':
    case 'money':
    case 'banknote':
      return Banknote
    case 'sparkles':
    case 'star':
    case 'points':
      return Sparkles
    case 'gift':
    default:
      return Gift
  }
}

function accentClasses(accent: Accent) {
  switch (accent) {
    case 'emerald':
      return {
        shell: 'bg-emerald-500/10 ring-emerald-500/25 text-emerald-400',
        value: 'text-emerald-400',
      }
    case 'amber':
      return {
        shell: 'bg-amber-500/10 ring-amber-500/25 text-amber-400',
        value: 'text-amber-400',
      }
    case 'blue':
      return {
        shell: 'bg-sky-500/10 ring-sky-500/25 text-sky-400',
        value: 'text-sky-400',
      }
    case 'violet':
      return {
        shell: 'bg-violet-500/10 ring-violet-500/25 text-violet-400',
        value: 'text-violet-400',
      }
    case 'indigo':
      return {
        shell: 'bg-indigo-500/10 ring-indigo-500/25 text-indigo-400',
        value: 'text-indigo-400',
      }
    case 'sky':
      return {
        shell: 'bg-cyan-500/10 ring-cyan-500/25 text-cyan-400',
        value: 'text-cyan-400',
      }
  }
}

function formatBenefitValue(b: CompanyBenefitItem): string {
  if (b.value == null || b.value === '') return '—'
  const unit = b.unit?.trim()
  return unit ? `${b.value} ${unit}` : String(b.value)
}

function pickFromSeed<T extends string>(
  options: readonly T[],
  seed: string,
): T {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return options[hash % options.length]!
}

/** Stable pseudo-random icon/color for display (not saved). */
function displayStyle(b: CompanyBenefitItem, index: number) {
  const seed = `${b.key ?? ''}|${b.label}|${index}`
  return {
    icon: pickFromSeed(BENEFIT_ICON_OPTIONS, seed),
    color: normalizeColor(pickFromSeed(BENEFIT_COLOR_OPTIONS, `c|${seed}`)),
  }
}

function emptyBenefit(): CompanyBenefitItem {
  return {
    label: '',
    description: '',
    value: '',
    unit: '',
    icon: '',
    color: '',
    enabled: true,
  }
}

function toEditable(b: CompanyBenefitItem): CompanyBenefitItem {
  return {
    key: b.key,
    label: b.label ?? '',
    description: b.description ?? '',
    value: b.value ?? '',
    unit: b.unit ?? '',
    icon: '',
    color: '',
    enabled: b.enabled !== false,
  }
}

function toSaveItem(b: CompanyBenefitItem): CompanyBenefitItem | null {
  const label = b.label?.trim() ?? ''
  if (!label) return null
  const valueRaw = b.value
  const value =
    valueRaw != null && String(valueRaw).trim() !== ''
      ? String(valueRaw).trim()
      : null
  const item: CompanyBenefitItem = {
    label,
    description: b.description?.toString().trim() || null,
    value,
    unit: b.unit?.toString().trim() || null,
    icon: '',
    color: '',
    enabled: b.enabled !== false,
  }
  if (b.key?.trim()) item.key = b.key.trim()
  return item
}

function toSavePayload(items: CompanyBenefitItem[]): CompanyBenefitItem[] {
  return items
    .map(toSaveItem)
    .filter((b): b is CompanyBenefitItem => b != null)
}

type ModalMode =
  | { type: 'add' }
  | { type: 'edit'; index: number }

type CompanyBenefitsPanelProps = {
  companyId: number
  canEdit: boolean
  /** Compact layout for nested modals (e.g. admin companies) */
  embedded?: boolean
  title?: string
}

export function CompanyBenefitsPanel({
  companyId,
  canEdit,
  embedded = false,
  title = 'Benefits',
}: CompanyBenefitsPanelProps) {
  const [benefits, setBenefits] = useState<CompanyBenefitItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [isDefault, setIsDefault] = useState(false)
  const [modal, setModal] = useState<ModalMode | null>(null)
  const [form, setForm] = useState<CompanyBenefitItem>(emptyBenefit())

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCompanyBenefits(companyId)
      const list = Array.isArray(res.benefits) ? res.benefits : []
      setBenefits(list)
      setIsDefault(Boolean(res.is_default))
    } catch (err: unknown) {
      setBenefits([])
      setError(
        (err as { message?: string })?.message ?? 'Failed to load benefits',
      )
    } finally {
      setLoading(false)
    }
  }, [companyId])

  useEffect(() => {
    void load()
    setModal(null)
  }, [load])

  const openAdd = () => {
    if (benefits.length >= MAX_COMPANY_BENEFITS) {
      setError(`Maximum ${MAX_COMPANY_BENEFITS} benefits allowed.`)
      return
    }
    setForm(emptyBenefit())
    setModalError(null)
    setModal({ type: 'add' })
  }

  const openEdit = (index: number) => {
    const item = benefits[index]
    if (!item) return
    setForm(toEditable(item))
    setModalError(null)
    setModal({ type: 'edit', index })
  }

  const closeModal = () => {
    if (saving) return
    setModal(null)
    setModalError(null)
  }

  const persistList = async (nextList: CompanyBenefitItem[]) => {
    const payload = toSavePayload(nextList)
    if (payload.length > MAX_COMPANY_BENEFITS) {
      throw new Error(`Maximum ${MAX_COMPANY_BENEFITS} benefits allowed.`)
    }
    const res = await updateCompanyBenefits(companyId, { benefits: payload })
    const list = Array.isArray(res.benefits) ? res.benefits : payload
    setBenefits(list)
    setIsDefault(Boolean(res.is_default))
    return list
  }

  const saveModal = async () => {
    const item = toSaveItem(form)
    if (!item) {
      setModalError('Label is required.')
      return
    }
    if (!modal) return

    setSaving(true)
    setModalError(null)
    setError(null)
    try {
      const next =
        modal.type === 'add'
          ? [...benefits, item]
          : benefits.map((b, i) => (i === modal.index ? item : b))
      await persistList(next)
      setModal(null)
    } catch (err: unknown) {
      setModalError(
        (err as { message?: string })?.message ?? 'Failed to save benefit',
      )
    } finally {
      setSaving(false)
    }
  }

  const deleteFromModal = async () => {
    if (!modal || modal.type !== 'edit') return
    setSaving(true)
    setModalError(null)
    setError(null)
    try {
      const next = benefits.filter((_, i) => i !== modal.index)
      await persistList(next)
      setModal(null)
    } catch (err: unknown) {
      setModalError(
        (err as { message?: string })?.message ?? 'Failed to delete benefit',
      )
    } finally {
      setSaving(false)
    }
  }

  const displayItems = benefits
    .map((b, index) => ({ b, index }))
    .filter(({ b }) => (canEdit ? true : b.enabled !== false))

  const headerActions =
    canEdit && !loading ? (
      <Button
        type="button"
        variant="secondary"
        size={embedded ? 'sm' : undefined}
        disabled={benefits.length >= MAX_COMPANY_BENEFITS}
        onClick={openAdd}
      >
        <span className="inline-flex items-center gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          Add benefits
        </span>
      </Button>
    ) : null

  const body = (
    <>
      {error ? (
        <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading benefits…
        </div>
      ) : displayItems.length === 0 ? (
        <div className="py-8 text-sm text-[var(--text-muted)]">
          No benefits configured yet.
          {canEdit ? ' Click Add benefits to create one.' : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {displayItems.map(({ b, index }) => {
            const style = displayStyle(b, index)
            const Icon = benefitIcon(style.icon)
            const a = accentClasses(style.color)
            const isDisabled = b.enabled === false
            const valueText = formatBenefitValue(b)
            return (
              <div
                key={b.key ?? `${b.label}-${index}`}
                className={cn(
                  'flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-2)] px-4 py-3',
                  isDisabled && 'opacity-60',
                )}
              >
                <div
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ring-1',
                    isDisabled
                      ? 'bg-[var(--bg-3)] ring-[var(--border)] text-[var(--text-muted)]'
                      : a.shell,
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 overflow-hidden">
                  <div
                    className={cn(
                      'truncate text-sm font-semibold',
                      isDisabled
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]',
                    )}
                    title={b.label}
                  >
                    {b.label}
                  </div>
                  <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                    {isDisabled ? (
                      <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-3)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                        Disabled
                      </span>
                    ) : null}
                    {b.description ? (
                      <div
                        className="min-w-0 truncate text-xs text-[var(--text-muted)]"
                        title={b.description}
                      >
                        {b.description}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex max-w-[42%] shrink-0 items-center gap-2">
                  <div
                    className={cn(
                      'min-w-0 truncate text-sm font-semibold',
                      isDisabled ? 'text-[var(--text-muted)]' : a.value,
                    )}
                    title={valueText}
                  >
                    {valueText}
                  </div>
                  {canEdit ? (
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--bg-3)] hover:text-[var(--text-primary)]"
                      aria-label={`Edit ${b.label}`}
                      onClick={() => openEdit(index)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )

  const benefitForm = (
    <div className="space-y-3">
      {modalError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {modalError}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs text-[var(--text-muted)]">Label *</span>
          <Input
            value={form.label}
            disabled={saving}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            placeholder="e.g. PTO"
          />
        </label>
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs text-[var(--text-muted)]">Description</span>
          <Input
            value={form.description ?? ''}
            disabled={saving}
            onChange={(e) =>
              setForm((f) => ({ ...f, description: e.target.value }))
            }
            placeholder="Short description (optional)"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Value</span>
          <Input
            value={form.value == null ? '' : String(form.value)}
            disabled={saving}
            onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
            placeholder="e.g. 10, Unlimited, Flexible"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[var(--text-muted)]">Unit</span>
          <Input
            value={form.unit ?? ''}
            disabled={saving}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
            placeholder="e.g. days, hours, /year, %"
          />
        </label>
      </div>
      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={form.enabled !== false}
          disabled={saving}
          onChange={(e) =>
            setForm((f) => ({ ...f, enabled: e.target.checked }))
          }
        />
        Enabled
      </label>
    </div>
  )

  const modalUi = (
    <Modal
      open={Boolean(modal)}
      onClose={closeModal}
      title={modal?.type === 'edit' ? 'Edit benefit' : 'Add benefit'}
      description={
        modal?.type === 'edit'
          ? 'Update this benefit. Save replaces the full benefits list on the server.'
          : 'Create a new benefit. Save replaces the full benefits list on the server.'
      }
      surface="form"
      contentClassName="max-w-lg"
      footer={
        <>
          {modal?.type === 'edit' ? (
            <Button
              type="button"
              variant="danger"
              disabled={saving}
              onClick={() => void deleteFromModal()}
              className="mr-auto"
            >
              <span className="inline-flex items-center gap-1.5">
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={closeModal}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving || !form.label.trim()}
            onClick={() => void saveModal()}
          >
            {saving ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving…
              </span>
            ) : (
              'Save'
            )}
          </Button>
        </>
      }
    >
      {benefitForm}
    </Modal>
  )

  if (embedded) {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {title}
            </div>
            {isDefault ? (
              <div className="text-xs text-[var(--text-muted)]">
                Showing defaults (not saved yet)
              </div>
            ) : null}
          </div>
          {headerActions}
        </div>
        {body}
        {modalUi}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-base font-semibold text-[var(--text-primary)]">
            Benefits
          </div>
          <div className="text-sm text-[var(--text-muted)]">
            A quick overview of your company benefits.
            {isDefault ? ' (defaults)' : null}
          </div>
        </div>
        {headerActions}
      </div>

      <Card className="rounded-3xl shadow-sm">
        <CardHeader>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {title}
          </div>
        </CardHeader>
        <CardContent className="pt-0">{body}</CardContent>
      </Card>
      {modalUi}
    </div>
  )
}
