import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { listAdminCompanies } from "../api/adminCompanies";
import { apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  canAcceptJobRequests,
  isCompanyScopedRole,
  type UserRole,
} from "../auth/types";
import { useJobRequests } from "../jobRequests/JobRequestsContext";
import { PendingJobRequestCard } from "../jobRequests/PendingJobRequestCard";
import { openNotificationsBell } from "../jobRequests/openNotificationsBell";
import { getJobLocationFilterOptions } from "../data/jobLocationFilterOptions";
import {
  buildJobDescriptionPrefillFromRequest,
  jobDescriptionPrefillHasValues,
  type JobDescriptionLocationState,
  type JobDescriptionPrefill,
  type JobFullResponse,
} from "./jobDescriptionPrefill";
import { CookieExpiredModal } from "./CookieExpiredModal";
import { useLinkedInCookie } from "./LinkedInCookieContext";
import { JobDescriptionPage } from "./JobDescriptionPage";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { cn } from "../ui/cn";
import {
  formatJobRecruitersDisplay,
  type JobRecruitersFields,
} from "./jobRecruiters";
import {
  usePageHeaderActionsToolbar,
  usePageHeaderTitleAddon,
} from "../layout/PageHeaderToolbar";

const PAGE_SIZE = 100;

type Recruiter = { recruiter_id: number; name: string };
type CompanyMember = {
  member_id: number;
  auth_user_id: string;
  company_id: number;
  name: string;
  contact_email?: string;
  designation?: string;
  country?: string;
};
type AssignedMember = {
  member_id: number;
  auth_user_id: string;
  name: string;
  contact_email?: string;
  designation?: string;
};
type JobMemberVisibilityResponse = {
  job_id: number | string;
  granted_user_uuids?: string[];
};

const AUDIENCE_OPTIONS = ["internal", "external", "both"];
const OPENINGS_OPTIONS = ["All", "1", "2", "3", "4", "5+", "10+"];

type JobRow = JobRecruitersFields & {
  job_id: string;
  job_title: string;
  client: string;
  created_at: string;
  job_status?: string | null;
  company_id?: number | null;
  company_logo_url?: string | null;
  assigned_members?: AssignedMember[] | null;
};

function getJobAssignedMembers(job: JobRow): AssignedMember[] {
  return Array.isArray(job.assigned_members) ? job.assigned_members : [];
}

function formatAssignedMembersDisplay(members: AssignedMember[]): string {
  return members
    .map((m) => m.name?.trim() || m.contact_email?.trim() || "")
    .filter(Boolean)
    .join(", ");
}

function getAssignedMemberUuids(job: JobRow): string[] {
  return getJobAssignedMembers(job)
    .map((m) => m.auth_user_id?.trim())
    .filter((id): id is string => Boolean(id));
}

type JobsResponse = {
  total: number;
  total_entries: number;
  jobs: JobRow[];
};

type FilterPayload = {
  user_uuid: string | null;
  my_jobs: boolean;
  search: string;
  status: string;
  tags: string;
  department: string;
  client: string;
  location: string;
  recruiter_id: number | null;
  remote_status: string;
  audience: string;
  language: string;
  number_of_openings: string;
  page: number;
};

type JobStatus = "active" | "draft" | "closed";
const JOB_STATUS_OPTIONS: JobStatus[] = ["active", "draft", "closed"];

function normalizeJobStatus(v: string | null | undefined): JobStatus {
  const status = (v ?? "active").trim().toLowerCase();
  if (status === "active" || status === "draft" || status === "closed") {
    return status;
  }
  if (status === "close") return "closed";
  return "active";
}

function titleCaseJobStatus(status: string | null | undefined): string {
  const normalized = normalizeJobStatus(status);
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function jobStatusPillClassName(status: string | null | undefined): string {
  const normalized = normalizeJobStatus(status);
  if (normalized === "active") return "jobs-status-pill--active";
  if (normalized === "draft") return "jobs-status-pill--draft";
  return "jobs-status-pill--closed";
}

function formatDate(s: string): string {
  if (!s) return "";
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString("en-US", opts);
  } catch {
    return s;
  }
}

function getPageNumbers(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const cur = current + 1;
  if (cur <= 3) return [1, 2, 3, "…", total];
  if (cur >= total - 2) return [1, "…", total - 2, total - 1, total];
  return [1, "…", cur - 1, cur, cur + 1, "…", total];
}

type FilterOptionsKey = "tags" | "departments" | "clients";

/** A selected option that the freshly loaded list no longer offers. */
function isStaleOption(value: string, options: string[]): boolean {
  return value !== "All" && options.length > 0 && !options.includes(value);
}

const DEFAULT_FILTERS = {
  my_jobs: false,
  status: "active",
  tags: "All",
  department: "All",
  client: "All",
  location: "All",
  recruiter_id: null as number | null,
  remote_status: "All",
  audience: "All",
  number_of_openings: "All",
};

export function JobsPage() {
  const { user } = useAuth();
  const { ensureChecked: ensureLinkedInCookieChecked } = useLinkedInCookie();
  const isCompanyRole =
    user?.role != null && isCompanyScopedRole(user.role as UserRole);
  const canAssignMembers =
    user?.role === "company" || user?.role === "admin";
  const canManageJobs =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const canManageJobRequests = canAcceptJobRequests(user?.role);
  const {
    jobRequests,
    loading: jobRequestsLoading,
    acceptingId,
    acceptJobRequest,
    rejectingId,
    rejectJobRequest,
  } = useJobRequests();
  const latestJobRequest = canManageJobRequests ? jobRequests[0] : undefined;
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<JobsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const searchRef = useRef(search);
  searchRef.current = search;
  const searchInitialisedRef = useRef(false);
  const pageRef = useRef(page);
  pageRef.current = page;
  /** Monotonic id so a slow response cannot overwrite a newer one. */
  const requestSeqRef = useRef(0);
  // Keyed on the trimmed value so adding trailing spaces does not refetch.
  const trimmedSearch = search.trim();

  const navigate = useNavigate();
  const location = useLocation();
  const [editLoadingJobId, setEditLoadingJobId] = useState<string | null>(null);
  const [deleteLoadingJobId, setDeleteLoadingJobId] = useState<string | null>(
    null,
  );
  const [statusUpdatingJobId, setStatusUpdatingJobId] = useState<string | null>(
    null,
  );
  const [deleteJob, setDeleteJob] = useState<JobRow | null>(null);
  const [companyMembers, setCompanyMembers] = useState<CompanyMember[]>([]);
  const [companyMembersLoading, setCompanyMembersLoading] = useState(false);
  const [companyMembersError, setCompanyMembersError] = useState<string | null>(
    null,
  );
  const [memberVisibilityByJobId, setMemberVisibilityByJobId] = useState<
    Record<string, string[]>
  >({});
  const [assignMembersJob, setAssignMembersJob] = useState<JobRow | null>(null);
  const [selectedMemberUuids, setSelectedMemberUuids] = useState<string[]>([]);
  const [assignMembersSaving, setAssignMembersSaving] = useState(false);
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobModalPrefill, setJobModalPrefill] = useState<
    JobDescriptionLocationState["jobDescriptionPrefill"] | null
  >(null);
  const [jobModalEditPayload, setJobModalEditPayload] = useState<
    JobDescriptionLocationState["jobFullEdit"] | null
  >(null);
  const [pendingJobRequestIdToAccept, setPendingJobRequestIdToAccept] = useState<
    number | null
  >(null);
  const [skipLinkedInSourcing, setSkipLinkedInSourcing] = useState(false);
  const [cookieCheckLoading, setCookieCheckLoading] = useState(false);
  const [cookieExpiredOpen, setCookieExpiredOpen] = useState(false);
  const [cookieExpiredMessage, setCookieExpiredMessage] = useState<string | null>(
    null,
  );
  const [pendingNewJobLaunch, setPendingNewJobLaunch] = useState<{
    prefill: JobDescriptionPrefill | null;
    pendingRequestId: number | null;
  } | null>(null);

  const openJobEditor = useCallback(
    (opts: {
      prefill?: JobDescriptionPrefill | null;
      pendingRequestId?: number | null;
      skipSourcing?: boolean;
    }) => {
      setJobModalPrefill(opts.prefill ?? null);
      setJobModalEditPayload(null);
      setPendingJobRequestIdToAccept(opts.pendingRequestId ?? null);
      setSkipLinkedInSourcing(Boolean(opts.skipSourcing));
      setJobModalOpen(true);
    },
    [],
  );

  const beginNewJobCreate = useCallback(
    async (opts?: {
      prefill?: JobDescriptionPrefill | null;
      pendingRequestId?: number | null;
    }) => {
      const launch = {
        prefill: opts?.prefill ?? null,
        pendingRequestId: opts?.pendingRequestId ?? null,
      };

      if (!user?.id) {
        setError("You must be signed in to create a job.");
        return;
      }

      setCookieCheckLoading(true);
      setError(null);
      try {
        const result = await ensureLinkedInCookieChecked({ force: true });
        if (result.expired) {
          setPendingNewJobLaunch(launch);
          setCookieExpiredMessage(result.message ?? null);
          setCookieExpiredOpen(true);
          return;
        }
        openJobEditor({
          prefill: launch.prefill,
          pendingRequestId: launch.pendingRequestId,
          skipSourcing: false,
        });
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to validate LinkedIn cookie",
        );
      } finally {
        setCookieCheckLoading(false);
      }
    },
    [ensureLinkedInCookieChecked, openJobEditor, user?.id],
  );

  const openNewJobModal = useCallback(() => {
    void beginNewJobCreate();
  }, [beginNewJobCreate]);

  const closeJobModal = useCallback(() => {
    setJobModalOpen(false);
    setJobModalPrefill(null);
    setJobModalEditPayload(null);
    setSkipLinkedInSourcing(false);
  }, []);

  const launchPendingNewJob = useCallback(
    (skipSourcing: boolean) => {
      if (!pendingNewJobLaunch) return;
      const launch = pendingNewJobLaunch;
      setPendingNewJobLaunch(null);
      setCookieExpiredOpen(false);
      setCookieExpiredMessage(null);
      openJobEditor({
        prefill: launch.prefill,
        pendingRequestId: launch.pendingRequestId,
        skipSourcing,
      });
    },
    [openJobEditor, pendingNewJobLaunch],
  );

  useEffect(() => {
    const state = location.state as JobDescriptionLocationState | null;
    if (!state?.jobFullEdit && !state?.jobDescriptionPrefill) return;

    if (state.jobFullEdit?.job) {
      setJobModalPrefill(null);
      setJobModalEditPayload(state.jobFullEdit);
      setPendingJobRequestIdToAccept(state.pendingJobRequestIdToAccept ?? null);
      setSkipLinkedInSourcing(false);
      setJobModalOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }

    if (
      state.jobDescriptionPrefill &&
      jobDescriptionPrefillHasValues(state.jobDescriptionPrefill)
    ) {
      const prefill = state.jobDescriptionPrefill;
      const pendingRequestId = state.pendingJobRequestIdToAccept ?? null;
      navigate(location.pathname, { replace: true, state: {} });
      void beginNewJobCreate({ prefill, pendingRequestId });
      return;
    }

    navigate(location.pathname, { replace: true, state: {} });
  }, [beginNewJobCreate, location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!jobModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [jobModalOpen]);

  const handleEditJob = useCallback(
    async (e: MouseEvent, jobId: string) => {
      e.preventDefault();
      e.stopPropagation();
      setEditLoadingJobId(jobId);
      setError(null);
      try {
        const data = await apiJson<JobFullResponse>(`/jobs/${jobId}/full`);
        setJobModalPrefill(null);
        setJobModalEditPayload(data);
        setSkipLinkedInSourcing(false);
        setJobModalOpen(true);
      } catch (err: any) {
        setError(err?.message ?? "Failed to load job for editing");
      } finally {
        setEditLoadingJobId(null);
      }
    },
    [],
  );

  const confirmDeleteJob = useCallback(async () => {
    if (!deleteJob) return;

    setDeleteLoadingJobId(deleteJob.job_id);
    setError(null);
    try {
      await apiJson<unknown>(`/jobs/${deleteJob.job_id}`, { method: "DELETE" });

      setData((prev) => {
        if (!prev) return prev;
        const nextJobs = prev.jobs.filter((j) => j.job_id !== deleteJob.job_id);
        const nextTotalEntries = Math.max(
          0,
          (prev.total_entries ?? prev.total ?? nextJobs.length) - 1,
        );
        return {
          ...prev,
          jobs: nextJobs,
          total_entries: nextTotalEntries,
          total: nextTotalEntries,
        };
      });

      setDeleteJob(null);
    } catch (err: any) {
      setError(err?.message ?? "Failed to delete job");
    } finally {
      setDeleteLoadingJobId(null);
    }
  }, [deleteJob]);

  const handleJobStatusUpdate = useCallback(
    async (jobId: string, nextStatus: JobStatus) => {
      setStatusUpdatingJobId(jobId);
      setError(null);
      try {
        await apiJson(`/jobs/${jobId}/status`, {
          method: "PATCH",
          // API/DB store "close"; the UI vocabulary is "closed".
          body: JSON.stringify({
            job_status: nextStatus === "closed" ? "close" : nextStatus,
          }),
        });
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            jobs: prev.jobs.map((job) =>
              job.job_id === jobId ? { ...job, job_status: nextStatus } : job,
            ),
          };
        });
      } catch (err: any) {
        setError(err?.message ?? "Failed to update job status");
      } finally {
        setStatusUpdatingJobId(null);
      }
    },
    [],
  );

  const fetchCompanyMembers = useCallback(
    async (job?: JobRow | null): Promise<CompanyMember[]> => {
      if (!user?.id || !canAssignMembers) {
        setCompanyMembers([]);
        return [];
      }
      setCompanyMembersLoading(true);
      setCompanyMembersError(null);
      try {
        let companyId: number | null = null;

        if (user.role === "admin") {
          const fromJob = job?.company_id != null ? Number(job.company_id) : NaN;
          if (Number.isFinite(fromJob)) {
            companyId = fromJob;
          } else if (job?.client?.trim()) {
            const companies = await listAdminCompanies();
            const clientName = job.client.trim().toLowerCase();
            const match = companies.find(
              (c) => c.company_name.trim().toLowerCase() === clientName,
            );
            companyId = match?.company_id ?? null;
          }
        } else {
          const companies = await apiJson<
            Array<{ company_id?: number; company_name?: string | null }>
          >(`/companies?user_uuid=${encodeURIComponent(user.id)}`);
          const list = Array.isArray(companies) ? companies : [];
          const byUserCompanyName = user.company_name?.trim()
            ? list.find(
                (c) =>
                  c.company_name?.trim().toLowerCase() ===
                  user.company_name?.trim().toLowerCase(),
              )
            : null;
          const picked =
            byUserCompanyName ?? list.find((c) => c.company_id != null);
          companyId =
            picked?.company_id != null ? Number(picked.company_id) : null;
          if (!Number.isFinite(companyId)) companyId = null;
        }

        if (companyId == null) {
          setCompanyMembers([]);
          if (user.role === "admin") {
            setCompanyMembersError("No company found for this job.");
          }
          return [];
        }
        const raw = await apiJson<unknown>(
          `/admin/company-members?company_id=${encodeURIComponent(String(companyId))}`,
        );
        const members = Array.isArray(raw) ? raw : [];
        const normalized = members
          .map((m) => {
            const obj = m as Record<string, unknown>;
            const authUserId =
              typeof obj.auth_user_id === "string"
                ? obj.auth_user_id.trim()
                : "";
            const memberId =
              typeof obj.member_id === "number"
                ? obj.member_id
                : Number(obj.member_id);
            const companyMemberId =
              typeof obj.company_id === "number"
                ? obj.company_id
                : Number(obj.company_id);
            if (!authUserId || !Number.isFinite(memberId)) return null;
            const member: CompanyMember = {
              member_id: memberId,
              auth_user_id: authUserId,
              company_id: Number.isFinite(companyMemberId)
                ? companyMemberId
                : 0,
              name: typeof obj.name === "string" ? obj.name : "Unknown member",
            };
            if (typeof obj.contact_email === "string") {
              member.contact_email = obj.contact_email;
            }
            if (typeof obj.designation === "string") {
              member.designation = obj.designation;
            }
            if (typeof obj.country === "string") {
              member.country = obj.country;
            }
            return member;
          })
          .filter((m): m is CompanyMember => m != null);
        setCompanyMembers(normalized);
        return normalized;
      } catch (err: any) {
        setCompanyMembers([]);
        setCompanyMembersError(err?.message ?? "Failed to load company members");
        return [];
      } finally {
        setCompanyMembersLoading(false);
      }
    },
    [canAssignMembers, user?.company_name, user?.id, user?.role],
  );

  const openAssignMembersModal = useCallback(
    async (job: JobRow) => {
      setAssignMembersJob(job);
      setSelectedMemberUuids([]);
      await fetchCompanyMembers(job);
      const jobKey = String(job.job_id);
      const existing = memberVisibilityByJobId[jobKey];
      const fromJob = getAssignedMemberUuids(job);
      setSelectedMemberUuids(existing ?? fromJob);
    },
    [fetchCompanyMembers, memberVisibilityByJobId],
  );

  const toggleMemberSelection = useCallback((authUserId: string) => {
    setSelectedMemberUuids((prev) =>
      prev.includes(authUserId)
        ? prev.filter((id) => id !== authUserId)
        : [...prev, authUserId],
    );
  }, []);

  /** Who the open job currently grants visibility to — the seed the modal starts from. */
  const assignedMemberUuids = useMemo(() => {
    if (!assignMembersJob) return [];
    const jobKey = String(assignMembersJob.job_id);
    return (
      memberVisibilityByJobId[jobKey] ?? getAssignedMemberUuids(assignMembersJob)
    );
  }, [assignMembersJob, memberVisibilityByJobId]);

  /** Order-insensitive: saving an unchanged selection would be a no-op. */
  const isSelectionUnchanged = useMemo(() => {
    if (selectedMemberUuids.length !== assignedMemberUuids.length) return false;
    const selected = new Set(selectedMemberUuids);
    return assignedMemberUuids.every((id) => selected.has(id));
  }, [assignedMemberUuids, selectedMemberUuids]);

  const saveMemberVisibility = useCallback(async () => {
    if (!assignMembersJob) return;
    setAssignMembersSaving(true);
    setError(null);
    try {
      const response = await apiJson<JobMemberVisibilityResponse>(
        `/jobs/${encodeURIComponent(assignMembersJob.job_id)}/member-visibility`,
        {
          method: "PUT",
          body: JSON.stringify({ user_uuids: selectedMemberUuids }),
        },
      );
      const granted = Array.isArray(response?.granted_user_uuids)
        ? response.granted_user_uuids
        : selectedMemberUuids;
      const grantedSet = new Set(granted);
      const nextAssigned: AssignedMember[] = companyMembers
        .filter((member) => grantedSet.has(member.auth_user_id))
        .map((member) => ({
          member_id: member.member_id,
          auth_user_id: member.auth_user_id,
          name: member.name,
          ...(member.contact_email
            ? { contact_email: member.contact_email }
            : {}),
          ...(member.designation ? { designation: member.designation } : {}),
        }));
      const jobKey = String(assignMembersJob.job_id);
      setMemberVisibilityByJobId((prev) => ({
        ...prev,
        [jobKey]: granted,
      }));
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          jobs: prev.jobs.map((job) =>
            String(job.job_id) === jobKey
              ? { ...job, assigned_members: nextAssigned }
              : job,
          ),
        };
      });
      setAssignMembersJob(null);
    } catch (err: any) {
      setError(err?.message ?? "Failed to update member visibility");
    } finally {
      setAssignMembersSaving(false);
    }
  }, [assignMembersJob, companyMembers, selectedMemberUuids]);

  const fetchRecruiters = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await apiJson<Recruiter[]>(
        `/recruiters?user_uuid=${encodeURIComponent(user.id)}`,
      );
      setRecruiters(Array.isArray(list) ? list : []);
    } catch {
      setRecruiters([]);
    }
  }, [user?.id]);

  // `/jobs/{key}` responds with `{ [key]: string[] }`.
  const fetchFilterOptions = useCallback(
    async (key: FilterOptionsKey, setOptions: (options: string[]) => void) => {
      if (!user?.id) return;
      try {
        const res = await apiJson<Partial<Record<FilterOptionsKey, string[]>>>(
          `/jobs/${key}?user_uuid=${encodeURIComponent(user.id)}&my_jobs=false`,
        );
        const options = res?.[key];
        setOptions(Array.isArray(options) ? options : []);
      } catch {
        setOptions([]);
      }
    },
    [user?.id],
  );

  const fetchJobs = useCallback(
    async (pageNum: number, overrideFilters?: typeof DEFAULT_FILTERS) => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      const f = overrideFilters ?? filtersRef.current;
      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);
      try {
        const payload: FilterPayload = {
          user_uuid: user.id,
          my_jobs: f.my_jobs,
          search: searchRef.current.trim(),
          status: f.status,
          tags: f.tags,
          department: f.department,
          client: f.client,
          location: f.location,
          recruiter_id: f.recruiter_id,
          remote_status: f.remote_status,
          audience: f.audience,
          language: "All",
          number_of_openings: f.number_of_openings,
          page: pageNum,
        };
        const res = await apiJson<JobsResponse>("/jobs/filter", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (seq !== requestSeqRef.current) return;
        setData(res);
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        setError(err?.message ?? "Failed to load jobs");
        setData(null);
      } finally {
        // A superseded response must not clear the newer request's spinner.
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [user?.id],
  );

  const refreshJobsAfterCreate = useCallback(() => {
    setData((prev) => {
      if (!prev) return prev;
      const current = prev.total_entries ?? prev.total ?? prev.jobs.length;
      const next = current + 1;
      return { ...prev, total: next, total_entries: next };
    });
    if (pageRef.current !== 0) setPage(0);
    else void fetchJobs(0);
  }, [fetchJobs]);

  useEffect(() => {
    fetchJobs(page);
  }, [page, fetchJobs]);

  // Search hits the API, so debounce it and restart from page 0. The first run is
  // skipped so mounting does not duplicate the fetch above.
  useEffect(() => {
    if (!searchInitialisedRef.current) {
      searchInitialisedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      // Off page 1, changing `page` is enough — the effect above refetches.
      if (pageRef.current !== 0) setPage(0);
      else fetchJobs(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [trimmedSearch, fetchJobs]);

  useEffect(() => {
    fetchRecruiters();
  }, [fetchRecruiters]);

  useEffect(() => {
    fetchFilterOptions("tags", setTags);
    fetchFilterOptions("departments", setDepartments);
    fetchFilterOptions("clients", setClients);
  }, [fetchFilterOptions]);

  useEffect(() => {
    if (
      isStaleOption(filters.tags, tags) ||
      isStaleOption(filters.department, departments) ||
      isStaleOption(filters.client, clients)
    ) {
      setFilters((prev) => ({
        ...prev,
        tags: isStaleOption(prev.tags, tags) ? "All" : prev.tags,
        department: isStaleOption(prev.department, departments)
          ? "All"
          : prev.department,
        client: isStaleOption(prev.client, clients) ? "All" : prev.client,
      }));
    }
  }, [
    tags,
    departments,
    clients,
    filters.tags,
    filters.department,
    filters.client,
  ]);

  const handleApplyFilters = useCallback(() => {
    setPage(0);
    fetchJobs(0);
  }, [fetchJobs]);

  const handleClearFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setPage(0);
    fetchJobs(0, DEFAULT_FILTERS);
  }, [fetchJobs]);

  const totalPages = data
    ? Math.ceil((data.total_entries ?? data.total) / PAGE_SIZE)
    : 0;
  // Search is applied server-side by `POST /jobs/filter`, so `total_entries` already
  // reflects it and these rows are the current page of matches.
  const rows = useMemo(() => data?.jobs ?? [], [data?.jobs]);

  const jobsCount = data?.total_entries ?? data?.total ?? rows.length;

  const pageHeaderTitleAddon = useMemo(
    () => (
      <span className="jobs-count-badge" aria-label={`${jobsCount} jobs`}>
        {jobsCount}
      </span>
    ),
    [jobsCount],
  );

  const pageHeaderActionsToolbar = useMemo(
    () => (
      <div className="page-header-jobs-tools">
        <div className="input-with-icon page-header-jobs-search">
          <Search className="h-4 w-4" aria-hidden />
          <Input
            className={search ? "pr-8" : undefined}
            placeholder="Search jobs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search jobs"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        {canManageJobs ? (
          <Button
            size="md"
            onClick={openNewJobModal}
            disabled={cookieCheckLoading}
          >
            {cookieCheckLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            New job
          </Button>
        ) : null}
      </div>
    ),
    [canManageJobs, cookieCheckLoading, openNewJobModal, search],
  );

  usePageHeaderTitleAddon(pageHeaderTitleAddon);
  usePageHeaderActionsToolbar(pageHeaderActionsToolbar);

  return (
    <div className="jobs-page">
      <CookieExpiredModal
        open={cookieExpiredOpen}
        message={cookieExpiredMessage}
        onClose={() => {
          setCookieExpiredOpen(false);
          setPendingNewJobLaunch(null);
          setCookieExpiredMessage(null);
        }}
        onCreateManually={() => launchPendingNewJob(true)}
      />
      <Modal
        open={Boolean(deleteJob)}
        title="Delete job"
        surface="form"
        description={
          deleteJob
            ? `Are you sure you want to delete "${deleteJob.job_title}"? This action cannot be undone.`
            : undefined
        }
        onClose={() => {
          if (deleteLoadingJobId) return;
          setDeleteJob(null);
        }}
        contentClassName="max-w-lg"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteJob(null)}
              disabled={Boolean(deleteLoadingJobId)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-rose-600 hover:bg-rose-700"
              onClick={() => void confirmDeleteJob()}
              disabled={!deleteJob || Boolean(deleteLoadingJobId)}
            >
              {deleteLoadingJobId ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  Deleting…
                </span>
              ) : (
                "Delete"
              )}
            </Button>
          </>
        }
      />
      <Modal
        open={Boolean(assignMembersJob)}
        title="Assign members"
        surface="form"
        description={
          assignMembersJob
            ? `Choose members who can see "${assignMembersJob.job_title}".`
            : undefined
        }
        onClose={() => {
          if (assignMembersSaving) return;
          setAssignMembersJob(null);
        }}
        contentClassName="max-w-lg"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAssignMembersJob(null)}
              disabled={assignMembersSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void saveMemberVisibility()}
              disabled={
                assignMembersSaving ||
                companyMembersLoading ||
                isSelectionUnchanged
              }
            >
              {assignMembersSaving ? "Saving…" : "Save assignment"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {companyMembersError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {companyMembersError}
            </div>
          ) : null}
          {companyMembersLoading ? (
            <div className="py-3 text-sm text-[var(--text-muted)]">
              Loading members…
            </div>
          ) : companyMembers.length === 0 ? (
            <div className="py-3 text-sm text-[var(--text-muted)]">
              No company members found.
            </div>
          ) : (
            <div className="form-panel max-h-72 space-y-2 overflow-y-auto p-2">
              {companyMembers.map((member) => {
                const checked = selectedMemberUuids.includes(member.auth_user_id);
                return (
                  <label
                    key={member.member_id}
                    className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 transition hover:bg-[var(--bg-3)]"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={() => toggleMemberSelection(member.auth_user_id)}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-[var(--text-primary)]">
                        {member.name}
                      </span>
                      <span className="block text-xs text-[var(--text-muted)]">
                        {member.designation?.trim() || "Member"}
                        {member.contact_email ? ` • ${member.contact_email}` : ""}
                        {member.country ? ` • ${member.country}` : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
      {jobModalOpen
        ? createPortal(
            <div className="fixed inset-0 z-[10000]" role="presentation">
              <div
                className="app-modal-scrim absolute inset-0"
                onClick={closeJobModal}
                aria-hidden
              />
              <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">
                <div
                  className="app-portal w-full max-w-[min(96vw,1280px)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <JobDescriptionPage
                    embedded
                    initialPrefill={jobModalPrefill}
                    initialJobFull={jobModalEditPayload ?? undefined}
                    skipLinkedInSourcing={skipLinkedInSourcing}
                    onRequestClose={closeJobModal}
                    onSaveAndClose={
                      pendingJobRequestIdToAccept != null
                        ? async () => {
                            try {
                              await acceptJobRequest(pendingJobRequestIdToAccept);
                              refreshJobsAfterCreate();
                            } finally {
                              setPendingJobRequestIdToAccept(null);
                            }
                          }
                        : undefined
                    }
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      <div className="jobs-main">
          {canManageJobRequests ? (
            <>
              {jobRequestsLoading && !latestJobRequest ? (
                <div
                  className="mb-4 h-[4.5rem] animate-pulse rounded-2xl bg-[var(--bg-3)]"
                  aria-hidden
                />
              ) : latestJobRequest ? (
                <div className="mb-4">
                  <PendingJobRequestCard
                    request={latestJobRequest}
                    accepting={
                      acceptingId === latestJobRequest.request_id ||
                      cookieCheckLoading
                    }
                    rejecting={rejectingId === latestJobRequest.request_id}
                    otherPendingCount={Math.max(0, jobRequests.length - 1)}
                    onOpenNotifications={openNotificationsBell}
                    onAccept={() =>
                      void beginNewJobCreate({
                        prefill: buildJobDescriptionPrefillFromRequest(
                          latestJobRequest,
                        ),
                        pendingRequestId: latestJobRequest.request_id,
                      })
                    }
                    onReject={() => {
                      void (async () => {
                        try {
                          await rejectJobRequest(latestJobRequest.request_id);
                        } catch (err: unknown) {
                          const msg =
                            err && typeof err === "object" && "message" in err
                              ? String((err as { message: string }).message)
                              : "Failed to reject job request";
                          setError(msg);
                        }
                      })();
                    }}
                  />
                </div>
              ) : null}
            </>
          ) : null}

          {error ? (
            <div className="jobs-alert mb-4">
              {error}
            </div>
          ) : null}

          <div
            className={cn(
              "jobs-table-wrap",
              // Keep the previous results visible (dimmed) while refetching.
              loading && data && "pointer-events-none opacity-60 transition-opacity",
            )}
          >
            {loading && !data ? (
              <div className="flex items-center justify-center py-16 text-sm text-[var(--text-muted)]">
                Loading jobs…
              </div>
            ) : rows.length === 0 ? (
              <div className="jobs-empty">
                <div className="jobs-empty__icon">
                  <Search className="h-5 w-5" />
                </div>
                <div className="jobs-empty__title">No jobs found</div>
                <div className="jobs-empty__sub">
                  Try clearing filters or adjusting your search.
                </div>
              </div>
            ) : (
              <table className="jobs-table">
                <colgroup>
                  <col className="jobs-table__col-title" />
                  <col className="jobs-table__col-client" />
                  <col className="jobs-table__col-status" />
                  <col className="jobs-table__col-created" />
                  <col className="jobs-table__col-recruiter" />
                  {canAssignMembers ? (
                    <col className="jobs-table__col-assign" />
                  ) : null}
                  {canManageJobs ? (
                    <col className="jobs-table__col-actions" />
                  ) : null}
                </colgroup>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Client</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Recruiter</th>
                    {canAssignMembers ? (
                      <th className="jobs-table__col-assign">Assign members</th>
                    ) : null}
                    {canManageJobs ? (
                      <th className="text-right" aria-label="Actions" />
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((job) => (
                    <tr
                      key={job.job_id}
                      onClick={() =>
                        navigate("/candidates", {
                          state: {
                            kanbanJob: {
                              job_id: job.job_id,
                              job_title: job.job_title,
                              client: job.client,
                              company_logo_url: job.company_logo_url ?? undefined,
                            },
                          },
                        })
                      }
                    >
                      <td>
                        <div
                          className="jobs-table__title jobs-table__cell-truncate"
                          title={job.job_title}
                        >
                          {job.job_title}
                        </div>
                      </td>
                      <td>
                        <span
                          className="jobs-table__cell-truncate"
                          title={job.client}
                        >
                          {job.client}
                        </span>
                      </td>
                      <td className="jobs-table__status-cell">
                        {canManageJobs ? (
                          <Select
                            value={normalizeJobStatus(job.job_status)}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onChange={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const nextStatus = normalizeJobStatus(
                                e.target.value,
                              );
                              if (
                                nextStatus === normalizeJobStatus(job.job_status)
                              ) {
                                return;
                              }
                              void handleJobStatusUpdate(job.job_id, nextStatus);
                            }}
                            disabled={statusUpdatingJobId === job.job_id}
                            className={cn(
                              "jobs-status-pill",
                              jobStatusPillClassName(job.job_status),
                            )}
                          >
                            {JOB_STATUS_OPTIONS.map((statusOption) => (
                              <option key={statusOption} value={statusOption}>
                                {titleCaseJobStatus(statusOption)}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <span
                            className={cn(
                              "jobs-status-pill jobs-status-pill--readonly",
                              jobStatusPillClassName(job.job_status),
                            )}
                          >
                            {titleCaseJobStatus(job.job_status)}
                          </span>
                        )}
                      </td>
                      <td>{formatDate(job.created_at)}</td>
                      <td>
                        <span
                          className="jobs-table__cell-truncate"
                          title={formatJobRecruitersDisplay(job) || undefined}
                        >
                          {formatJobRecruitersDisplay(job) || "—"}
                        </span>
                      </td>
                      {canAssignMembers ? (
                        <td
                          className="jobs-table__col-assign"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                        >
                          {(() => {
                            const assignedMembers = getJobAssignedMembers(job);
                            const names =
                              formatAssignedMembersDisplay(assignedMembers);
                            const assignedCount = assignedMembers.length;
                            const buttonLabel =
                              assignedCount === 0
                                ? "Assign"
                                : companyMembers.length > 0 &&
                                    assignedCount === companyMembers.length
                                  ? "All members"
                                  : `${assignedCount} assigned`;

                            return (
                              <div className="jobs-table__assign-cell">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  className="h-7 shrink-0 text-xs"
                                  title={names || undefined}
                                  onClick={() =>
                                    void openAssignMembersModal(job)
                                  }
                                >
                                  {buttonLabel}
                                </Button>
                              </div>
                            );
                          })()}
                        </td>
                      ) : null}
                      {canManageJobs ? (
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="jobs-table__actions">
                            <button
                              type="button"
                              className="jobs-icon-btn jobs-icon-btn--edit"
                              aria-label={`Edit job: ${job.job_title}`}
                              disabled={editLoadingJobId === job.job_id}
                              onClick={(e) => void handleEditJob(e, job.job_id)}
                            >
                              {editLoadingJobId === job.job_id ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                              ) : (
                                <Pencil className="h-4 w-4 shrink-0" />
                              )}
                            </button>
                            <button
                              type="button"
                              className="jobs-icon-btn jobs-icon-btn--danger"
                              aria-label={`Delete job: ${job.job_title}`}
                              disabled={deleteLoadingJobId === job.job_id}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDeleteJob(job);
                              }}
                            >
                              {deleteLoadingJobId === job.job_id ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4 shrink-0" />
                              )}
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {!loading && data && totalPages > 1 ? (
            <div className="jobs-pagination">
              <div className="jobs-pagination__meta">
                Page {page + 1} of {totalPages} · Showing {page * PAGE_SIZE + 1}
                –
                {Math.min(
                  (page + 1) * PAGE_SIZE,
                  data.total_entries ?? data.total,
                )}{" "}
                of {data.total_entries ?? data.total}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <div className="jobs-pagination__pages">
                  {getPageNumbers(page, totalPages).map((p, i) =>
                    p === "…" ? (
                      <span
                        key={`ellipsis-${i}`}
                        className="px-2 text-[var(--text-muted)]"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage((p as number) - 1)}
                        className={cn(
                          "jobs-page-btn",
                          page === (p as number) - 1 && "jobs-page-btn--active",
                        )}
                      >
                        {p}
                      </button>
                    ),
                  )}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages - 1}
                  onClick={() =>
                    setPage((p) => Math.min(totalPages - 1, p + 1))
                  }
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
      </div>

      <section className="jobs-panel jobs-filters-panel">
        <div className="jobs-panel__header">
          <div>
            <div className="jobs-panel__title">Filters</div>
            <p className="jobs-panel__sub">
              Refine jobs by status, location, and more.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearFilters}
            className="jobs-clear-btn"
          >
            Clear
          </button>
        </div>
        <div className="jobs-panel__body space-y-4">
          <FilterRow label="Status">
            <Select
              className="text-xs"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, status: e.target.value }))
              }
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </Select>
          </FilterRow>
          {!isCompanyRole ? (
            <FilterRow label="Tags">
              <Select
                className="text-xs"
                value={filters.tags}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, tags: e.target.value }))
                }
              >
                <option value="All">All</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          {!isCompanyRole ? (
            <FilterRow label="Department">
              <Select
                className="text-xs"
                value={filters.department}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, department: e.target.value }))
                }
              >
                <option value="All">All</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          {!isCompanyRole ? (
            <FilterRow label="Client">
              <Select
                className="text-xs"
                value={filters.client}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, client: e.target.value }))
                }
              >
                <option value="All">All</option>
                {clients.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          <FilterRow label="Location">
            <Select
              className="text-xs"
              value={filters.location}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, location: e.target.value }))
              }
            >
              <option value="All">All</option>
              {getJobLocationFilterOptions().map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </FilterRow>
          {!isCompanyRole ? (
            <FilterRow label="Recruiter">
              <Select
                className="text-xs"
                value={filters.recruiter_id ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setFilters((prev) => ({
                    ...prev,
                    recruiter_id: v ? Number(v) : null,
                  }));
                }}
              >
                <option value="">All</option>
                {recruiters.map((r) => (
                  <option key={r.recruiter_id} value={r.recruiter_id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          <FilterRow label="Remote status">
            <Select
              className="text-xs"
              value={filters.remote_status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  remote_status: e.target.value,
                }))
              }
            >
              <option value="All">All</option>
              <option value="no_remote">No remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
            </Select>
          </FilterRow>
          {!isCompanyRole ? (
            <FilterRow label="Audience">
              <Select
                className="text-xs"
                value={filters.audience}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, audience: e.target.value }))
                }
              >
                <option value="All">All</option>
                {AUDIENCE_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a.charAt(0).toUpperCase() + a.slice(1)}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          {!isCompanyRole ? (
            <FilterRow label="Number of openings">
              <Select
                className="text-xs"
                value={filters.number_of_openings}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    number_of_openings: e.target.value,
                  }))
                }
              >
                {OPENINGS_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            </FilterRow>
          ) : null}
          <Button
            className="mt-2 w-full"
            onClick={handleApplyFilters}
            disabled={loading}
          >
            {loading ? "Applying…" : "Apply filters"}
          </Button>
        </div>
      </section>
    </div>
  );
}

function FilterRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="jobs-filter-row">
      <div className="min-w-0">
        <div className="jobs-filter-row__label">{label}</div>
        {hint ? <div className="jobs-filter-row__hint">{hint}</div> : null}
      </div>
      {children}
    </div>
  );
}

