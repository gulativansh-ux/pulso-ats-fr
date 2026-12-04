import { Card, CardContent, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Input'

export function CompanyClientsPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <Card className="rounded-3xl border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-base font-semibold text-slate-900">Clients</div>
              <div className="text-sm text-slate-500">A lightweight list like the PDF.</div>
            </div>
            <div className="w-64 max-w-full">
              <Input placeholder="Search clients…" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <ul className="divide-y divide-slate-100">
              {['Meta', 'Google', 'Airbnb', 'MUNA', 'Veritech Inc.'].map((c) => (
                <li
                  key={c}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">{c}</div>
                    <div className="text-xs text-slate-500">Jobs: {Math.floor(Math.random() * 25) + 1}</div>
                  </div>
                  <div className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    Open
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

