import { Card, CardContent, CardHeader } from '../../ui/Card'

export function CompanyDashboardPage() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="rounded-3xl lg:col-span-2">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Company overview</div>
          <div className="text-sm text-slate-500">A clean, shared dashboard shell.</div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat title="Open jobs" value="12" />
            <Stat title="Candidates" value="248" />
            <Stat title="Interviews this week" value="18" />
          </div>
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-700">
            This area will show activity: new job requests, stage changes, interview outcomes, and
            offers.
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Clients</div>
          <div className="text-sm text-slate-500">Recently active</div>
        </CardHeader>
        <CardContent className="space-y-2">
          {['Meta', 'Google', 'Airbnb', 'MUNA', 'Veritech Inc.'].map((c) => (
            <div
              key={c}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3"
            >
              <div className="text-sm font-medium text-slate-900">{c}</div>
              <div className="text-xs text-slate-500">View</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
      <div className="text-xs font-medium text-slate-500">{title}</div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
    </div>
  )
}

