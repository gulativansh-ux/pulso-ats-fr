import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { isCompanyScopedRole, type UserRole } from "../auth/types";
import { useTheme } from "../theme/ThemeContext";
import { pickCandidateProfileImageUrl } from "./candidateProfileImage";
import { getDashboardChartPalette } from "./dashboard/dashboardCharts";
import { DashboardOverviewView } from "./dashboard/DashboardOverviewView";
import {
  formatPipelineStageLabel,
  normalizePipelineStageId,
  PIPELINE_STAGE_IDS,
} from "./pipelineStage";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
);

type DashboardScope = "global" | "scoped";

type DashboardData = {
  scope: DashboardScope;
  headerLabel: string;
  stats: Array<{
    label: string;
    value: string;
    icon:
      | "requests"
      | "jobs"
      | "candidates"
      | "clients"
      | "members"
      | "satisfaction"
      | "retention";
  }>;
  newRequests: Array<{
    title: string;
    company: string;
    urgency: "Low" | "Medium" | "High";
    status: "New" | "Accepted";
  }>;
  clients: Array<{ name: string; jobs: number }>;
  team: Array<{ name: string; title: string }>;
  charts: {
    activity: {
      labels: string[];
      jobsOpened: number[];
      candidatesAdded: number[];
    };
    urgency: { low: number; medium: number; high: number };
    pipeline: { labels: string[]; values: number[] };
    pipelineByJob: Array<{
      job: string;
      client: string;
      range: "7d" | "30d" | "90d";
      sourcing: number;
      screening: number;
      clientInterview: number;
      offer: number;
      hired: number;
    }>;
  };
};

function getHardcodedData(role: UserRole): DashboardData {
  const scope: DashboardScope = role === "admin" ? "global" : "scoped";
  const headerLabel =
    role === "admin"
      ? "System overview (All companies)"
      : isCompanyScopedRole(role)
        ? "Company overview"
        : "Recruiter overview (Your jobs)";

  const baseRequests: DashboardData["newRequests"] = [
    {
      title: "Product Designer",
      company: "Company Meta",
      urgency: "High",
      status: "Accepted",
    },
    {
      title: "Senior Backend Engineer",
      company: "Acme Inc",
      urgency: "High",
      status: "New",
    },
    {
      title: "Frontend Engineer",
      company: "Google",
      urgency: "Medium",
      status: "New",
    },
  ];

  const newRequests =
    scope === "global"
      ? baseRequests
      : baseRequests.filter((r) => r.company === "Company Meta");

  const clients =
    scope === "global"
      ? [
          { name: "Meta", jobs: 12 },
          { name: "Google", jobs: 9 },
          { name: "Airbnb", jobs: 4 },
          { name: "MUNA", jobs: 3 },
          { name: "Veritech Inc.", jobs: 2 },
        ]
      : [
          { name: "Meta", jobs: 12 },
          { name: "Veritech Inc.", jobs: 2 },
        ];

  const team =
    scope === "global"
      ? [
          { name: "Zain", title: "System Admin" },
          { name: "Ayesha Khan", title: "Recruiter" },
          { name: "Hamza Ali", title: "Recruiter" },
          { name: "Sarah Noor", title: "Hiring Manager" },
        ]
      : [
          { name: "Ayesha Khan", title: "Recruiter" },
          { name: "Hamza Ali", title: "Recruiter" },
        ];

  const stats: DashboardData["stats"] =
    scope === "global"
      ? [
          { label: "Job requests", value: "18", icon: "requests" },
          { label: "Open jobs", value: "57", icon: "jobs" },
          { label: "Candidates", value: "1,284", icon: "candidates" },
          { label: "Clients", value: "25", icon: "clients" },
        ]
      : isCompanyScopedRole(role)
        ? [
            { label: "Open jobs", value: "12", icon: "jobs" },
            { label: "Satisfaction", value: "92%", icon: "satisfaction" },
            { label: "Retention", value: "100%", icon: "retention" },
          ]
        : [
            { label: "Job requests", value: "4", icon: "requests" },
            { label: "Open jobs", value: "12", icon: "jobs" },
            { label: "Candidates", value: "248", icon: "candidates" },
            { label: "Clients", value: "7", icon: "clients" },
          ];

  const pipelineByJobGlobal: DashboardData["charts"]["pipelineByJob"] = [
    {
      job: "Senior Backend Engineer",
      client: "Google",
      range: "30d",
      sourcing: 5,
      screening: 8,
      clientInterview: 3,
      offer: 1,
      hired: 1,
    },
    {
      job: "Product Designer",
      client: "Meta",
      range: "30d",
      sourcing: 5,
      screening: 8,
      clientInterview: 3,
      offer: 1,
      hired: 0,
    },
    {
      job: "Data Scientist",
      client: "Amazon",
      range: "30d",
      sourcing: 4,
      screening: 8,
      clientInterview: 3,
      offer: 1,
      hired: 0,
    },
    {
      job: "Marketing Manager",
      client: "Airbnb",
      range: "30d",
      sourcing: 4,
      screening: 6,
      clientInterview: 1,
      offer: 1,
      hired: 0,
    },
    {
      job: "Product Designer",
      client: "Meta",
      range: "7d",
      sourcing: 3,
      screening: 4,
      clientInterview: 2,
      offer: 1,
      hired: 0,
    },
    {
      job: "Senior Backend Engineer",
      client: "Google",
      range: "7d",
      sourcing: 2,
      screening: 3,
      clientInterview: 1,
      offer: 0,
      hired: 0,
    },
    {
      job: "Product Designer",
      client: "Meta",
      range: "90d",
      sourcing: 12,
      screening: 17,
      clientInterview: 6,
      offer: 2,
      hired: 1,
    },
  ];

  const pipelineByJobScoped: DashboardData["charts"]["pipelineByJob"] = [
    {
      job: "Product Designer",
      client: "Meta",
      range: "30d",
      sourcing: 5,
      screening: 8,
      clientInterview: 3,
      offer: 1,
      hired: 0,
    },
    {
      job: "Product Designer",
      client: "Meta",
      range: "7d",
      sourcing: 3,
      screening: 4,
      clientInterview: 2,
      offer: 1,
      hired: 0,
    },
    {
      job: "Product Designer",
      client: "Meta",
      range: "90d",
      sourcing: 12,
      screening: 17,
      clientInterview: 6,
      offer: 2,
      hired: 1,
    },
  ];

  const charts =
    scope === "global"
      ? {
          activity: {
            labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            jobsOpened: [6, 9, 7, 11, 8, 5, 7],
            candidatesAdded: [120, 160, 140, 190, 170, 110, 150],
          },
          urgency: { low: 6, medium: 18, high: 12 },
          pipeline: {
            labels: ["Inbox", "First", "Client", "Offer"],
            values: [140, 62, 18, 7],
          },
          pipelineByJob: pipelineByJobGlobal,
        }
      : {
          activity: {
            labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            jobsOpened: [1, 2, 1, 3, 2, 1, 2],
            candidatesAdded: [18, 25, 22, 34, 28, 15, 21],
          },
          urgency: { low: 1, medium: 3, high: 2 },
          pipeline: {
            labels: ["Inbox", "First", "Client", "Offer"],
            values: [42, 18, 6, 2],
          },
          pipelineByJob: pipelineByJobScoped,
        };

  return { scope, headerLabel, stats, newRequests, clients, team, charts };
}

type JobRequestListItem = {
  client: string | null;
  position_title: string;
  urgency: string;
  job_status: string;
};

type DashboardRecruiterRow = {
  recruiter_id: number;
  name: string;
  contact_email?: string;
  phone?: string;
  designation?: string;
  experience_years?: number;
  country?: string;
};

type DashboardApiResponse = {
  kpis?: {
    new_requests?: number;
    open_jobs?: number;
    candidates?: number;
    clients?: number;
    /** Count of job request rows (may align with `job_requests_items.length`) */
    job_requests?: number;
  };
  weekly_activity?: Array<{
    date: string;
    jobs_opened: number;
    candidates_added: number;
  }>;
  urgency_mix?: { high?: number; medium?: number; low?: number };
  pipeline_snapshot?: {
    /** Keys may be any pipeline spelling (`First Interview`, `first_interview`, `extra_hired`, …). */
    stages?: Record<string, number | undefined>;
  };
  clients?: Array<{
    company_id: number;
    company_uuid: string;
    company_name: string;
  }>;
  team?: DashboardRecruiterRow[];
  company_team?: {
    recruiters?: DashboardRecruiterRow[];
    members?: Array<{
      member_id: number;
      auth_user_id?: string;
      name: string;
      contact_email: string;
      designation?: string;
      country?: string;
    }>;
  };
  /** Primary list from dashboard API */
  job_requests_items?: JobRequestListItem[] | null;
  /** Legacy / alternate key */
  job_requests?: JobRequestListItem[] | null;
  hired_candidates?: Array<{
    candidate_id: number;
    job_id: number;
    job_title?: string | null;
    name?: string | null;
    linkedin_profile_image_url?: string | null;
    location_country?: string | null;
    salary_expectation?: string | null;
    application_status?: string | null;
  }> | null;
};

type NewRequestDisplayRow = {
  key: string;
  title: string;
  company: string;
  urgency: "Low" | "Medium" | "High";
  statusLabel: string;
  statusTone: "neutral" | "warn" | "danger" | "good";
};

function normalizeDashboardUrgency(
  u: string | undefined,
): "Low" | "Medium" | "High" {
  const x = (u ?? "").toLowerCase().trim();
  if (x === "high") return "High";
  if (x === "low") return "Low";
  return "Medium";
}

/** Sum every API spelling of a stage into that pipeline bar. */
function pipelineSnapshotBarValues(
  stages: Record<string, unknown> | undefined | null,
): number[] {
  const totals = new Map<string, number>(
    PIPELINE_STAGE_IDS.map((id) => [id, 0]),
  );
  if (stages && typeof stages === "object") {
    for (const [key, value] of Object.entries(stages)) {
      const id = normalizePipelineStageId(key);
      if (!totals.has(id)) continue;
      const count = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(count)) continue;
      totals.set(id, (totals.get(id) ?? 0) + count);
    }
  }
  return PIPELINE_STAGE_IDS.map((id) => totals.get(id) ?? 0);
}

function mapJobRequestToDisplayRow(
  jr: {
    request_id?: number;
    position_title?: string;
    client?: string | null;
    urgency?: string;
    job_status?: string;
  },
  i: number,
  keyPrefix: string,
): NewRequestDisplayRow {
  const st = jobRequestStatusPill(jr.job_status);
  return {
    key: `${keyPrefix}-${jr.request_id ?? i}-${jr.position_title}-${String(jr.client)}`,
    title: jr.position_title?.trim() || "—",
    company: jr.client?.trim() ? jr.client : "—",
    urgency: normalizeDashboardUrgency(jr.urgency),
    statusLabel: st.label,
    statusTone: st.tone,
  };
}

type JobsFilterCountResponse = {
  total?: number;
  total_entries?: number;
  jobs?: Array<{ job_status?: string | null }>;
};

const ACTIVE_JOB_PAGE_LIMIT = 20;

function isActiveJobStatus(status: string | null | undefined): boolean {
  return (status ?? "active").trim().toLowerCase() === "active";
}

/** Count jobs whose status is active. Draft and closed rows are excluded. */
async function countActiveJobs(userId: string): Promise<number> {
  let page = 0;
  let seen = 0;
  let active = 0;
  let total = Number.POSITIVE_INFINITY;

  while (page < ACTIVE_JOB_PAGE_LIMIT && seen < total) {
    const res = await apiJson<JobsFilterCountResponse>("/jobs/filter", {
      method: "POST",
      body: JSON.stringify({
        user_uuid: userId,
        my_jobs: false,
        search: "",
        status: "",
        tags: "All",
        department: "All",
        location: "All",
        recruiter_id: null,
        remote_status: "All",
        audience: "All",
        language: "All",
        number_of_openings: "All",
        page,
      }),
    });
    const jobs = Array.isArray(res?.jobs) ? res.jobs : [];
    total = res?.total_entries ?? res?.total ?? seen + jobs.length;
    active += jobs.filter((job) => isActiveJobStatus(job.job_status)).length;
    seen += jobs.length;
    if (jobs.length === 0) break;
    page += 1;
  }

  return active;
}

function jobRequestStatusPill(jobStatus: string | undefined): {
  label: string;
  tone: NewRequestDisplayRow["statusTone"];
} {
  const s = (jobStatus ?? "").toLowerCase().trim();
  if (s === "accepted") return { label: "Accepted", tone: "good" };
  if (s === "completed") return { label: "Completed", tone: "good" };
  if (s === "pending") return { label: "Pending", tone: "warn" };
  if (!s) return { label: "—", tone: "neutral" };
  const label = s.replace(/_/g, " ");
  return {
    label: label.charAt(0).toUpperCase() + label.slice(1),
    tone: "neutral",
  };
}

export function DashboardPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const chartPalette = getDashboardChartPalette(theme);
  const role = (user?.role ?? "recruiter") as UserRole;
  const showCompanyExtras = !isCompanyScopedRole(role);

  const data = useMemo(() => getHardcodedData(role), [role]);
  const [dashboardData, setDashboardData] =
    useState<DashboardApiResponse | null>(null);
  const [companyNameFromCompaniesApi, setCompanyNameFromCompaniesApi] =
    useState<string | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardFetched, setDashboardFetched] = useState(false);
  const [activeJobCount, setActiveJobCount] = useState<number | null>(null);

  const fetchDashboard = useCallback(
    async (showSpinner: boolean) => {
      if (!user?.id) return;
      if (showSpinner) setDashboardLoading(true);
      const userId = user.id;
      try {
        const [dashboardResult, activeJobsResult] = await Promise.all([
          apiJson<DashboardApiResponse>(
            `/dashboard?user_uuid=${encodeURIComponent(userId)}`,
          ).then(
            (value) => ({ ok: true as const, value }),
            () => ({ ok: false as const }),
          ),
          countActiveJobs(userId).then(
            (value) => ({ ok: true as const, value }),
            () => ({ ok: false as const }),
          ),
        ]);
        setDashboardData(
          dashboardResult.ok ? (dashboardResult.value ?? null) : null,
        );
        if (activeJobsResult.ok) setActiveJobCount(activeJobsResult.value);
        setDashboardFetched(true);
      } finally {
        if (showSpinner) setDashboardLoading(false);
      }
    },
    [user?.id],
  );

  useEffect(() => {
    void fetchDashboard(true);
  }, [fetchDashboard]);

  useEffect(() => {
    if (!user?.id) return;
    const timer = window.setInterval(() => {
      void fetchDashboard(false);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchDashboard, user?.id]);

  useEffect(() => {
    if (!user?.id || !isCompanyScopedRole(role)) {
      setCompanyNameFromCompaniesApi(null);
      return;
    }
    apiJson<Array<{ company_name?: string | null }>>(
      `/companies?user_uuid=${encodeURIComponent(user.id)}`,
    )
      .then((list) => {
        if (!Array.isArray(list)) {
          setCompanyNameFromCompaniesApi(null);
          return;
        }
        const firstNamed = list.find((x) => x?.company_name?.trim());
        setCompanyNameFromCompaniesApi(
          firstNamed?.company_name?.trim() ?? null,
        );
      })
      .catch(() => setCompanyNameFromCompaniesApi(null));
  }, [role, user?.id]);

  const showDashboardLoading =
    dashboardLoading || (!!user?.id && !dashboardFetched);

  const companies = dashboardData?.clients ?? [];
  const companyDisplayNameFromApi = useMemo(() => {
    if (!isCompanyScopedRole(role)) return null;
    if (companies.length === 0) return null;
    const firstNamed = companies.find((c) => c.company_name?.trim());
    return firstNamed?.company_name?.trim() ?? null;
  }, [companies, role]);
  const companyDisplayName =
    isCompanyScopedRole(role) && user?.company_name?.trim()
      ? user.company_name.trim()
      : (companyNameFromCompaniesApi ?? companyDisplayNameFromApi);
  const recruiters: DashboardRecruiterRow[] =
    dashboardData?.company_team?.recruiters ?? dashboardData?.team ?? [];
  const isCompanyRole = isCompanyScopedRole(role);
  const hiredCandidates = dashboardData?.hired_candidates ?? [];

  const statCards = useMemo(() => {
    if (!isCompanyRole) return data.stats;
    return [
      ...data.stats,
      {
        label: "Hired candidates",
        value: String(hiredCandidates.length),
        icon: "candidates" as const,
      },
    ];
  }, [data.stats, hiredCandidates.length, isCompanyRole]);

  const newRequestRows: NewRequestDisplayRow[] = useMemo(() => {
    const raw =
      dashboardData?.job_requests_items ?? dashboardData?.job_requests;
    const hasApiList = dashboardFetched && Array.isArray(raw);
    if (hasApiList && raw) {
      return raw.map((jr, i) => mapJobRequestToDisplayRow(jr, i, "jr"));
    }
    return data.newRequests.map((r, i) => ({
      key: `fallback-${r.title}-${r.company}-${i}`,
      title: r.title,
      company: r.company,
      urgency: r.urgency,
      statusLabel: r.status === "Accepted" ? "Accepted" : "New",
      statusTone: r.status === "Accepted" ? "good" : "neutral",
    }));
  }, [
    dashboardData?.job_requests_items,
    dashboardData?.job_requests,
    dashboardFetched,
    data.newRequests,
  ]);

  const activityLine = useMemo(() => {
    const apiActivity = dashboardData?.weekly_activity;
    const labels = apiActivity?.length
      ? apiActivity.map((a) => {
          try {
            const d = new Date(a.date);
            return d.toLocaleDateString("en-US", { weekday: "short" });
          } catch {
            return a.date;
          }
        })
      : data.charts.activity.labels;
    const jobsOpened =
      apiActivity?.map((a) => a.jobs_opened) ?? data.charts.activity.jobsOpened;
    const candidatesAdded =
      apiActivity?.map((a) => a.candidates_added) ??
      data.charts.activity.candidatesAdded;
    return {
      labels,
      datasets: [
        {
          label: "Jobs opened",
          data: jobsOpened,
          borderColor: chartPalette.jobsLine,
          backgroundColor: chartPalette.jobsFill,
          tension: 0.35,
          fill: true,
          pointRadius: 2,
          pointHoverRadius: 3,
        },
        {
          label: "Candidates added",
          data: candidatesAdded,
          borderColor: chartPalette.candidatesLine,
          backgroundColor: chartPalette.candidatesFill,
          tension: 0.35,
          fill: true,
          pointRadius: 2,
          pointHoverRadius: 3,
        },
      ],
    };
  }, [dashboardData?.weekly_activity, data.charts.activity, chartPalette]);

  const urgencyDonut = useMemo(() => {
    const um = dashboardData?.urgency_mix;
    const low = um?.low ?? data.charts.urgency.low;
    const medium = um?.medium ?? data.charts.urgency.medium;
    const high = um?.high ?? data.charts.urgency.high;
    return {
      labels: ["Low", "Medium", "High"],
      datasets: [
        {
          data: [low, medium, high],
          backgroundColor: ["#6B7280", "#FBBF24", "#FF5470"],
          borderColor: ["#6B7280", "#FBBF24", "#FF5470"],
          borderWidth: 1,
          cutout: "68%",
        },
      ],
    };
  }, [dashboardData?.urgency_mix, data.charts.urgency]);

  const pipelineBar = useMemo(() => {
    const stages = dashboardData?.pipeline_snapshot?.stages;
    const labels = stages
      ? PIPELINE_STAGE_IDS.map((id) => formatPipelineStageLabel(id))
      : data.charts.pipeline.labels;
    const values = stages
      ? pipelineSnapshotBarValues(stages as Record<string, unknown>)
      : data.charts.pipeline.values;
    return {
      labels,
      datasets: [
        {
          label: "Candidates",
          data: values,
          backgroundColor: [...chartPalette.pipelineBars],
          borderRadius: 2,
        },
      ],
    };
  }, [dashboardData?.pipeline_snapshot?.stages, data.charts.pipeline, chartPalette]);


  const urgencyLegend = useMemo(() => {
    const um = dashboardData?.urgency_mix;
    const low = um?.low ?? data.charts.urgency.low;
    const medium = um?.medium ?? data.charts.urgency.medium;
    const high = um?.high ?? data.charts.urgency.high;
    return [
      { label: "High", value: high, color: "#FF5470" },
      { label: "Medium", value: medium, color: "#FBBF24" },
      { label: "Low", value: low, color: "#6B7280" },
    ];
  }, [dashboardData?.urgency_mix, data.charts.urgency]);

  const overviewStatCards = useMemo(() => {
    const kpis = dashboardData?.kpis;
    return statCards.map((s) => {
      let value = s.value;
      if (!showDashboardLoading) {
        if (s.label === "Hired candidates")
          value = String(hiredCandidates.length);
        else if (kpis) {
          if (s.icon === "requests")
            value = String(kpis.job_requests ?? kpis.new_requests ?? s.value);
          if (s.icon === "jobs") value = String(kpis.open_jobs ?? s.value);
          if (s.icon === "candidates")
            value = String(kpis.candidates ?? s.value).replace(
              /\B(?=(\d{3})+(?!\d))/g,
              ",",
            );
          if (s.icon === "clients") value = String(kpis.clients ?? s.value);
        }
      }
      return { label: s.label, value, icon: s.icon };
    });
  }, [statCards, showDashboardLoading, dashboardData?.kpis, hiredCandidates.length]);

  const summaryLine = useMemo(() => {
    const kpis = dashboardData?.kpis;
    const requests = kpis?.new_requests ?? kpis?.job_requests ?? "—";
    const jobs = activeJobCount ?? "—";
    const candidates = kpis?.candidates ?? "—";
    if (isCompanyRole) {
      return `${jobs} active jobs and ${hiredCandidates.length} hired candidates on your account.`;
    }
    return `${requests} job requests pending review, ${jobs} active jobs, and ${candidates} candidates in the pipeline today.`;
  }, [
    activeJobCount,
    dashboardData?.kpis,
    isCompanyRole,
    hiredCandidates.length,
  ]);

  const companyRows = useMemo(
    () =>
      companies.map((c) => ({
        id: String(c.company_uuid ?? c.company_id),
        companyId: c.company_id,
        name: c.company_name?.trim() || "—",
      })),
    [companies],
  );

  const teamRows = useMemo(
    () =>
      recruiters.map((r) => ({
        id: String(r.recruiter_id ?? r.name),
        name: r.name,
        title: r.designation?.trim() || "Recruiter",
      })),
    [recruiters],
  );

  const hiredRows = useMemo(
    () =>
      hiredCandidates.map((h) => ({
        id: h.candidate_id,
        name: h.name?.trim() || "Candidate",
        jobTitle: h.job_title?.trim() || "—",
        location: h.location_country,
        imageUrl: pickCandidateProfileImageUrl({
          linkedin_profile_image_url: h.linkedin_profile_image_url,
        }),
        applicationStatus: h.application_status,
      })),
    [hiredCandidates],
  );

  const overviewRequests = useMemo(
    () =>
      newRequestRows.map((r) => ({
        key: r.key,
        title: r.title,
        company: r.company,
        urgency: r.urgency,
        statusLabel: r.statusLabel,
      })),
    [newRequestRows],
  );

  return (
    <DashboardOverviewView
      loading={showDashboardLoading}
      role={role}
      userName={user?.name}
      companyDisplayName={companyDisplayName}
      statCards={overviewStatCards}
      summaryLine={summaryLine}
      newRequestRows={overviewRequests}
      companies={companyRows}
      recruiters={teamRows}
      activityLine={activityLine}
      urgencyDonut={urgencyDonut}
      pipelineBar={pipelineBar}
      urgencyLegend={urgencyLegend}
      hiredCandidates={hiredRows}
      showAdminPanels={showCompanyExtras}
    />
  );
}
