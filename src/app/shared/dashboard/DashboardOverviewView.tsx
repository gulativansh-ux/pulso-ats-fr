import {
  ArrowRight,
  Briefcase,
  Building2,
  FileText,
  Plus,
  Users,
} from 'lucide-react'
import type { ChartData } from 'chart.js'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import { Link } from 'react-router-dom'
import type { UserRole } from '../../auth/types'
import { isCompanyScopedRole } from '../../auth/types'
import { Aurora } from '../../components/ui/Aurora'
import { Avatar } from '../../components/ui/Avatar'
import { Badge, jobStatusBadgeKind, urgencyBadgeKind } from '../../components/ui/Badge'
import { Empty } from '../../components/ui/Empty'
import { KpiCard } from '../../components/ui/KpiCard'
import {
  getDashboardEyebrow,
  getFirstName,
} from '../../lib/greeting'
import { useTimeGreeting } from '../../lib/useTimeGreeting'
import { useTheme } from '../../theme/ThemeContext'
import {
  applicationStatusPillModifier,
  formatApplicationStatusLabel,
} from '../applicationStatus'
import { cn } from '../../ui/cn'
import {
  getDashboardBarOptions,
  getDashboardChartPalette,
  getDashboardDoughnutOptions,
  getDashboardLineOptions,
} from './dashboardCharts'

export type DashboardStat = {
  label: string
  value: string
  icon: string
}

export type DashboardRequestRow = {
  key: string
  title: string
  company: string
  urgency: 'Low' | 'Medium' | 'High'
  statusLabel: string
}

export type DashboardCompanyRow = {
  id: string
  companyId: number
  name: string
}

export type DashboardTeamRow = {
  id: string
  name: string
  title: string
}

export type HiredCandidateRow = {
  id: number
  name: string
  jobTitle: string
  location?: string | null
  imageUrl?: string | null
  applicationStatus?: string | null
}

type DashboardOverviewViewProps = {
  loading: boolean
  role: UserRole
  userName?: string | null
  companyDisplayName?: string | null
  statCards: DashboardStat[]
  summaryLine: string
  newRequestRows: DashboardRequestRow[]
  companies: DashboardCompanyRow[]
  recruiters: DashboardTeamRow[]
  activityLine: ChartData<'line'>
  urgencyDonut: ChartData<'doughnut'>
  pipelineBar: ChartData<'bar'>
  urgencyLegend: { label: string; value: number; color: string }[]
  hiredCandidates?: HiredCandidateRow[]
  showAdminPanels?: boolean
}

function kpiIcon(icon: string) {
  const size = 16
  if (icon === 'requests') return <FileText size={size} />
  if (icon === 'jobs') return <Briefcase size={size} />
  if (icon === 'candidates') return <Users size={size} />
  return <Building2 size={size} />
}

function urgencyToKind(u: string) {
  return urgencyBadgeKind(u.toLowerCase())
}

export function DashboardOverviewView({
  loading,
  role,
  userName,
  companyDisplayName,
  statCards,
  summaryLine,
  newRequestRows,
  companies,
  recruiters,
  activityLine,
  urgencyDonut,
  pipelineBar,
  urgencyLegend,
  hiredCandidates = [],
  showAdminPanels = true,
}: DashboardOverviewViewProps) {
  const isCompany = isCompanyScopedRole(role)
  const firstName = getFirstName(userName)
  const greeting = useTimeGreeting()
  const eyebrow = getDashboardEyebrow(role)
  const { theme } = useTheme()
  const chartPalette = getDashboardChartPalette(theme)
  const lineChartOptions = getDashboardLineOptions(theme)
  const barChartOptions = getDashboardBarOptions(theme)
  const doughnutChartOptions = getDashboardDoughnutOptions(theme)

  const newJobPath = role === 'recruiter' ? '/recruiter/requests/new' : '/requests/new'

  return (
    <div className="dashboard-stack">
      {/* Hero + KPIs */}
      <div className="card dashboard-hero">
        <Aurora variant={2} opacity={theme === 'light' ? 0.22 : 0.4} />
        <div className="dashboard-hero-inner">
          <div className="dashboard-hero-copy">
            <div className="eyebrow" style={{ color: 'var(--accent-primary)' }}>
              {eyebrow}
            </div>
            <div className="display display-md" style={{ marginTop: 8 }}>
              {greeting}, {firstName}
              <span className="accent-dot" />
            </div>
            <div className="muted" style={{ marginTop: 8, fontSize: 14 }}>
              {loading ? 'Loading your dashboard…' : summaryLine}
            </div>
            {!isCompany ? (
              <div className="row" style={{ marginTop: 18, flexWrap: 'wrap' }}>
                <Link to={newJobPath} className="btn btn-primary">
                  <Plus size={15} />
                  New job request
                </Link>
                <Link to="/candidates" className="btn btn-secondary">
                  <Users size={15} />
                  Add candidate
                </Link>
              </div>
            ) : (
              <div className="row" style={{ marginTop: 18, flexWrap: 'wrap' }}>
                <Link to="/candidates" className="btn btn-primary">
                  <Users size={15} />
                  View candidates
                </Link>
              </div>
            )}
          </div>

          <div className="dashboard-kpi-grid">
            {statCards.map((s) => (
              <KpiCard
                key={s.label}
                label={s.label}
                value={loading ? '…' : s.value}
                icon={kpiIcon(s.icon)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid-dashboard-2-1">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Weekly activity</div>
              <div className="card-sub">Jobs opened vs. candidates added · Last 7 days</div>
            </div>
            <div className="row dashboard-chart-legend" style={{ fontSize: 12 }}>
              <span className="row" style={{ gap: 6 }}>
                <span
                  className="dashboard-chart-legend-swatch"
                  style={{ background: chartPalette.legendJobs }}
                />
                Jobs
              </span>
              <span className="row" style={{ gap: 6, marginLeft: 12 }}>
                <span
                  className="dashboard-chart-legend-swatch"
                  style={{ background: chartPalette.legendCandidates }}
                />
                Candidates
              </span>
            </div>
          </div>
          <div className="dashboard-chart-wrap">
            {loading ? (
              <ChartPlaceholder />
            ) : (
              <Line data={activityLine} options={lineChartOptions} />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Urgency mix</div>
              <div className="card-sub">Active jobs by priority</div>
            </div>
          </div>
          <div className="row" style={{ alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
            <div className="dashboard-chart-wrap--donut" style={{ width: 160, height: 160 }}>
              {loading ? (
                <ChartPlaceholder />
              ) : (
                <Doughnut data={urgencyDonut} options={doughnutChartOptions} />
              )}
            </div>
            <div className="stack-sm" style={{ minWidth: 110 }}>
              {urgencyLegend.map((u) => (
                <div key={u.label} className="row-between" style={{ fontSize: 13 }}>
                  <span className="row" style={{ gap: 8 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        background: u.color,
                        borderRadius: 2,
                      }}
                    />
                    {u.label}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {u.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pipeline */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Pipeline snapshot</div>
            <div className="card-sub">Candidates per stage · Today</div>
          </div>
          <Link to="/jobs" className="btn btn-ghost btn-sm">
            Open jobs
            <ArrowRight size={14} />
          </Link>
        </div>
        <div className="dashboard-chart-wrap dashboard-chart-wrap--bar">
          {loading ? (
            <ChartPlaceholder />
          ) : (
            <Bar data={pipelineBar} options={barChartOptions} />
          )}
        </div>
      </div>

      {/* Hired candidates — company */}
      {isCompany && hiredCandidates.length > 0 ? (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Hired candidates</div>
              <div className="card-sub">
                {companyDisplayName
                  ? `Recent hires at ${companyDisplayName}`
                  : 'Recent hires on your jobs'}
              </div>
            </div>
            <Badge kind="active">{hiredCandidates.length}</Badge>
          </div>
          <div className="stack-sm">
            {hiredCandidates.map((c) => (
              <div key={c.id} className="row dashboard-task-row">
                <Avatar name={c.name} id={String(c.id)} size="sm" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                    {c.jobTitle}
                    {c.location ? ` · ${c.location}` : ''}
                  </div>
                </div>
                <span
                  className={cn(
                    'candidate-application-status-pill',
                    applicationStatusPillModifier(c.applicationStatus),
                  )}
                >
                  {formatApplicationStatusLabel(c.applicationStatus)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Job requests table + side panels */}
      {showAdminPanels && !isCompany ? (
        <div className="grid-dashboard-2-1">
          <div className="card dashboard-job-requests-card">
            <div className="card-header">
              <div>
                <div className="card-title">Job requests</div>
                <div className="card-sub">Position, client, urgency, and status</div>
              </div>
              <Link to={newJobPath} className="btn btn-ghost btn-sm">
                New request
              </Link>
            </div>
            <div className="dashboard-job-requests-table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Position</th>
                    <th>Client</th>
                    <th>Urgency</th>
                    <th style={{ textAlign: 'right' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {newRequestRows.map((r) => (
                    <tr key={r.key}>
                      <td>{r.title}</td>
                      <td className="cell-muted">{r.company}</td>
                      <td>
                        <Badge kind={urgencyToKind(r.urgency)}>{r.urgency.toUpperCase()}</Badge>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Badge kind={jobStatusBadgeKind(r.statusLabel)}>
                          {r.statusLabel.toUpperCase()}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {newRequestRows.length === 0 && !loading ? (
                    <tr>
                      <td colSpan={4}>
                        <Empty title="No job requests" sub="New requests will appear here." />
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="stack-lg" style={{ gap: 16 }}>
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Clients</div>
                  <div className="card-sub">Companies in your portfolio</div>
                </div>
                <Badge kind="info">{companies.length}</Badge>
              </div>
              <div className="stack-sm">
                {companies.map((c) => (
                  <Link
                    key={c.id}
                    to={`/clients/${c.companyId}`}
                    className="row dashboard-client-row"
                  >
                    <Avatar name={c.name} id={c.id} size="sm" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                    </div>
                  </Link>
                ))}
                {companies.length === 0 && !loading ? (
                  <Empty title="No clients" sub="Companies will appear here." />
                ) : null}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Team</div>
                  <div className="card-sub">Recruiters from your firm</div>
                </div>
                <Badge kind="info">{recruiters.length}</Badge>
              </div>
              <div className="stack-sm">
                {recruiters.map((r) => (
                  <div key={r.id} className="row" style={{ padding: '6px 4px' }}>
                    <Avatar name={r.name} id={r.id} size="sm" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{r.name}</div>
                      <div className="muted" style={{ fontSize: 11 }}>
                        {r.title}
                      </div>
                    </div>
                  </div>
                ))}
                {recruiters.length === 0 && !loading ? (
                  <Empty title="No team members" sub="Recruiters will appear here." />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Company: clients + team when not admin panels */}
      {isCompany ? (
        <div className="grid-dashboard-2">
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Your company</div>
                <div className="card-sub">{companyDisplayName ?? 'Company overview'}</div>
              </div>
            </div>
            <div className="stack-sm">
              {companies.length > 0 ? (
                companies.map((c) => (
                  <div key={c.id} className="row dashboard-task-row">
                    <Avatar name={c.name} id={c.id} size="sm" />
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                  </div>
                ))
              ) : (
                <Empty title="Company" sub={companyDisplayName ?? 'Loading…'} />
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Team</div>
                <div className="card-sub">Recruiters on your account</div>
              </div>
              <Badge kind="info">{recruiters.length}</Badge>
            </div>
            <div className="stack-sm">
              {recruiters.map((r) => (
                <div key={r.id} className="row" style={{ padding: '6px 4px' }}>
                  <Avatar name={r.name} id={r.id} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{r.name}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {r.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ChartPlaceholder() {
  return (
    <div
      className="row"
      style={{
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-muted)',
        fontSize: 13,
      }}
    >
      Loading chart…
    </div>
  )
}
