import { useEffect, useState } from 'react'
import { resolveCompanyIdForUser } from '../../api/companyDocuments'
import { useAuth } from '../../auth/AuthContext'
import { CompanyBenefitsPanel } from '../../shared/CompanyBenefitsPanel'
import { Loader2 } from 'lucide-react'

export function CompanyBenefitsPage() {
  const { user } = useAuth()
  const canEdit = user?.role === 'company'
  const [companyId, setCompanyId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function resolve() {
      if (!user?.id) {
        setCompanyId(null)
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        const id = await resolveCompanyIdForUser(user.id, user.company_name)
        if (cancelled) return
        setCompanyId(id)
        if (id == null) {
          setError('Company not found for this account.')
        }
      } catch (err: unknown) {
        if (cancelled) return
        setCompanyId(null)
        setError(
          (err as { message?: string })?.message ??
            'Failed to resolve company',
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void resolve()
    return () => {
      cancelled = true
    }
  }, [user?.id, user?.company_name])

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading…
      </div>
    )
  }

  if (error || companyId == null) {
    return (
      <div className="mx-auto max-w-7xl">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error ?? 'Company not found for this account.'}
        </div>
      </div>
    )
  }

  return <CompanyBenefitsPanel companyId={companyId} canEdit={canEdit} />
}
