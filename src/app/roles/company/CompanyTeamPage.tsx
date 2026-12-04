import { useCallback, useEffect, useState } from 'react'
import { apiJson } from '../../api/client'
import { getFieldErrors } from '../../api/validation'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../../ui/Button'
import { Card, CardContent, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Input'

type Recruiter = { recruiter_id: number; name: string }

type CreateRecruiterBody = {
  email: string
  password: string
  name: string
  phone: string
  designation: string
  experience_years: number | ''
  country: string
}

export function CompanyTeamPage() {
  const { user } = useAuth()
  const [recruiters, setRecruiters] = useState<Recruiter[]>([])
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  const fetchRecruiters = useCallback(async () => {
    if (!user?.id) return
    setListLoading(true)
    setListError(null)
    try {
      const list = await apiJson<Recruiter[]>(`/recruiters?user_uuid=${encodeURIComponent(user.id)}`)
      setRecruiters(Array.isArray(list) ? list : [])
    } catch (err: any) {
      setListError(err?.message ?? 'Failed to load recruiters')
      setRecruiters([])
    } finally {
      setListLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    fetchRecruiters()
  }, [fetchRecruiters])

  const [body, setBody] = useState<CreateRecruiterBody>({
    email: '',
    password: '',
    name: '',
    phone: '',
    designation: '',
    experience_years: '',
    country: '',
  })
  const [submitLoading, setSubmitLoading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function onSubmit() {
    setSubmitLoading(true)
    setSubmitError(null)
    setFieldErrors({})
    try {
      const payload = {
        ...body,
        experience_years:
          body.experience_years === '' ? 0 : Number(body.experience_years),
      }
      await apiJson<unknown>('/company/recruiters', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      fetchRecruiters()
    } catch (e) {
      setFieldErrors(getFieldErrors(e))
      setSubmitError((e as any)?.message ?? 'Request failed')
    } finally {
      setSubmitLoading(false)
    }
  }

  const canSubmit = body.email && body.password && body.name

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 xl:grid-cols-2">
      <Card className="rounded-3xl border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Create Recruiter</div>
          <div className="text-sm text-slate-500">POST /company/recruiters</div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={body.name} onChange={(e) => setBody({ ...body, name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input value={body.email} onChange={(e) => setBody({ ...body, email: e.target.value })} />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                value={body.password}
                onChange={(e) => setBody({ ...body, password: e.target.value })}
              />
              {fieldErrors.password ? (
                <div className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</div>
              ) : null}
            </Field>
            <Field label="Phone">
              <Input value={body.phone} onChange={(e) => setBody({ ...body, phone: e.target.value })} />
            </Field>
            <Field label="Designation">
              <Input
                value={body.designation}
                onChange={(e) => setBody({ ...body, designation: e.target.value })}
              />
            </Field>
            <Field label="Experience (years)">
              <Input
                type="number"
                min={0}
                value={body.experience_years === '' ? '' : body.experience_years}
                onChange={(e) => {
                  const v = e.target.value
                  setBody({
                    ...body,
                    experience_years: v === '' ? '' : Number(v),
                  })
                }}
              />
            </Field>
            <Field label="Country">
              <Input value={body.country} onChange={(e) => setBody({ ...body, country: e.target.value })} />
            </Field>
          </div>

          <div className="mt-4 flex items-center justify-end gap-3">
            <Button disabled={!canSubmit || submitLoading} onClick={onSubmit}>
              {submitLoading ? 'Creating…' : 'Create recruiter'}
            </Button>
          </div>

          {submitError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {submitError}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Team</div>
          <div className="text-sm text-slate-500">Recruiters in your company.</div>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          {listLoading ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading recruiters…</div>
          ) : listError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {listError}
            </div>
          ) : recruiters.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">No recruiters</div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <ul className="divide-y divide-slate-100">
                {recruiters.map((r) => (
                  <li
                    key={r.recruiter_id}
                    className="group flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 ring-1 ring-indigo-100">
                        {(r.name?.trim()?.[0] ?? '?').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">{r.name}</div>
                        <div className="text-xs text-slate-500">Recruiter</div>
                      </div>
                    </div>
                    <div className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition group-hover:border-slate-300">
                      Manage
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label>
      <div className="mb-1 text-xs font-medium text-slate-600">{label}</div>
      {children}
    </label>
  )
}

