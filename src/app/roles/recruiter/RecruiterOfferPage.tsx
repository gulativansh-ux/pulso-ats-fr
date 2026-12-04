import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Card, CardContent, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Input'
import { Textarea } from '../../ui/Textarea'

type OfferDraft = {
  title: string
  company: string
  salary: string
  start_date: string
  pto: string
  holidays: string
  equipment: string
  role_responsibilities: string
  notes: string
}

export function RecruiterOfferPage() {
  const [draft, setDraft] = useState<OfferDraft>({
    title: 'Senior AI-Native Full Stack Engineer',
    company: 'Company Meta',
    salary: '',
    start_date: '',
    pto: '',
    holidays: '',
    equipment: '',
    role_responsibilities: '',
    notes: '',
  })

  const [sent, setSent] = useState(false)

  return (
    <div className="grid grid-cols-1 gap-5">
      <Card className="rounded-3xl">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-base font-semibold text-slate-900">Offer</div>
              <div className="text-sm text-slate-500">Compose and send.</div>
            </div>
            <Button onClick={() => setSent(true)}>Send</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Offer title">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Company">
              <Input value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
            </Field>
            <Field label="Salary">
              <Input value={draft.salary} onChange={(e) => setDraft({ ...draft, salary: e.target.value })} />
            </Field>
            <Field label="Start date">
              <Input
                type="date"
                value={draft.start_date}
                onChange={(e) => setDraft({ ...draft, start_date: e.target.value })}
              />
            </Field>
            <Field label="PTO">
              <Input value={draft.pto} onChange={(e) => setDraft({ ...draft, pto: e.target.value })} />
            </Field>
            <Field label="Holidays">
              <Input value={draft.holidays} onChange={(e) => setDraft({ ...draft, holidays: e.target.value })} />
            </Field>
            <Field label="Equipment">
              <Input value={draft.equipment} onChange={(e) => setDraft({ ...draft, equipment: e.target.value })} />
            </Field>
            <Field label="Notes">
              <Input value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </Field>
            <Field label="Role responsibilities" full>
              <Textarea
                rows={8}
                value={draft.role_responsibilities}
                onChange={(e) => setDraft({ ...draft, role_responsibilities: e.target.value })}
                placeholder="Bullet points, expectations, outcomes…"
              />
            </Field>
          </div>

          {sent ? (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Offer marked as sent (UI only for now).
            </div>
          ) : null}
        </CardContent>
      </Card>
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
      <div className="mb-1 text-xs font-medium text-slate-600">{label}</div>
      {children}
    </label>
  )
}

