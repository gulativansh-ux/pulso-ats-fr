import {
  Activity,
  Ban,
  Bot,
  CheckCircle2,
  FileText,
  LayoutGrid,
  Loader2,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  fetchLinkedInAgentTraces,
  type LinkedInAgentTrace,
} from "../api/agentTraces";
import { apiJson } from "../api/client";
import {
  AddCandidatesPage,
  type AddCandidatesPrefillState,
} from "./AddCandidatesPage";
import { isReopenAddCandidateLocationState } from "./addCandidateSave";
import { useAuth } from "../auth/AuthContext";
import { isCompanyScopedRole, type UserRole } from "../auth/types";
import type { TabId } from "../components/CandidateProfilePanel";
import {
  buildCandidateDetailsPath,
  buildKanbanReturnJobState,
  consumeKanbanCandidateReturnTo,
  normalizeRatingColor,
  persistKanbanCandidateReturnTo,
  type CandidateDetailsReturnTo,
  type RatingColorVariant,
} from "./candidateDetailApi";
import { CandidateAvatarImg } from "./CandidateAvatarImg";
import { pickCandidateProfileImageUrl } from "./candidateProfileImage";
import { RatingStarsDisplay } from "./RatingStarsDisplay";
import { JobsDropdown } from "../components/JobsDropdown";
import { usePageHeaderActionsToolbar } from "../layout/PageHeaderToolbar";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { cn } from "../ui/cn";
import {
  activityHintFromComments,
  type CandidateCommentEntry,
  deriveCardTags,
} from "./candidateComments";
import {
  applicationStatusPillModifier,
  formatApplicationStatusLabel,
  isTerminalApplicationStatus,
  normalizeApplicationStatus,
} from "./applicationStatus";
import type { KanbanJobLocationState, JobFullResponse } from "./jobDescriptionPrefill";
import { JobDescriptionPage } from "./JobDescriptionPage";
import { StageRecallReminderModal } from "./StageRecallReminderModal";
import { AddFeedbackModal } from "./AddFeedbackModal";
import { PoolMatchesPanel } from "./PoolMatchesPanel";
import type { BriefReviewState } from "./BriefReviewPage";
import { JdImproveModal, feedbackLabel, type JdSourceNote } from "./JdImproveModal";
import {
  isKnownPipelineStageId,
  normalizePipelineStageId,
  toPipelineStageApiStatus,
} from "./pipelineStage";

const STAGES = [
  { id: "inbox", name: "Inbox", color: "slate" },
  { id: "first", name: "First Interview", color: "slate" },
  { id: "internal_review", name: "Internal Review", color: "slate" },
  { id: "client_review", name: "Client Review", color: "slate" },
  { id: "client_interview", name: "Client Interview", color: "slate" },
  { id: "reviewing", name: "Reviewing", color: "amber" },
  { id: "offered", name: "Offered", color: "emerald" },
  { id: "hired", name: "Hired", color: "sky" },
] as const;

type BoardStage = {
  id: string;
  name: string;
  color: "slate" | "amber" | "emerald" | "sky";
};

type StageId = string;

type Candidate = {
  id: string;
  candidateId?: number;
  name: string;
  stage: StageId;
  company: string;
  rating: number;
  ratingColor?: RatingColorVariant;
  source: string;
  time: string;
  initials: string;
  hue: number;
  avatarUrl?: string;
  netTags: string[];
  activityHint: string | null;
  comments?: CandidateCommentEntry[] | null;
  applicationStatus: string;
  statusUpdating?: boolean;
  /** Added from the Chrome extension and not scraped yet: "pending", or "failed" (offers Rescrape). */
  scrapeStatus?: ScrapeStatus | null;
  scrapeError?: string | null;
};

type ScrapeStatus = "pending" | "failed";

/** How often the board re-reads candidates while a card is still being scraped. */
const SCRAPE_POLL_MS = 10_000;

function parseScrapeStatus(value: string | null | undefined): ScrapeStatus | null {
  return value === "pending" || value === "failed" ? value : null;
}

type ActivityItem = {
  id: string;
  title: string;
  description: string;
  createdAt: string;
};

/** Row shape returned by GET /jobs/{job_id}/feedback. */
type JobFeedbackApiItem = {
  id: number;
  kind: string;
  title: string | null;
  candidate_id: number | null;
  candidate_name: string | null;
  source: string;
  verdict: string;
  rejection_note: string;
  job_note: string | null;
  applied_jd_version: number | null;
  can_shape_jd: boolean;
  created_by_name: string | null;
  created_at: string;
};

type JobFeedbackApiResponse = {
  total?: number;
  limit?: number;
  offset?: number;
  items?: JobFeedbackApiItem[];
};

/** Re-scoring state for the selected job: progress while it runs, and what the latest
 *  run changed once it has finished. Everything it does is already live, so these
 *  counters are a report rather than a decision waiting to be made. */
type RescoreState = {
  status: "running" | "done" | "failed" | null;
  total: number;
  scored: number;
  failed: number;
  skipped: number;
  moved_to_in_consideration: number;
  moved_to_underrated: number;
  acknowledged: boolean;
  error_message: string | null;
};

/** While a run is going the counters move, so the banner polls. */
const RESCORE_POLL_MS = 5000;

/** One shared empty list, so clearing feedback that is already clear is a
 *  no-op for React instead of another render of this page. */
const NO_FEEDBACK: JobFeedbackApiItem[] = [];

function resolveBoardStageIdFromApiKey(apiKey: string): StageId {
  if (isKnownPipelineStageId(apiKey)) return normalizePipelineStageId(apiKey);
  const normalized = apiKey.trim().toLowerCase();
  if (!normalized) return "inbox";
  const underscored = normalized
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `extra_${underscored || "stage"}`;
}

function formatStageDisplayName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function resolveBoardStageFromApiKey(apiKey: string): BoardStage {
  const id = resolveBoardStageIdFromApiKey(apiKey);
  const existing = STAGES.find((stage) => stage.id === id);
  if (existing) return { ...existing };
  return {
    id,
    name: formatStageDisplayName(apiKey),
    color: "slate",
  };
}

function statusToStage(status: string): StageId {
  if (isKnownPipelineStageId(status || "inbox")) {
    return normalizePipelineStageId(status || "inbox");
  }
  return resolveBoardStageIdFromApiKey(status || "inbox");
}

function parseRating(s: string | undefined): number {
  if (!s) return 0;
  const m = String(s).match(/(\d+(?:\.\d+)?)/);
  return m ? Math.min(5, Math.max(0, parseFloat(m[1]))) : 0;
}

function formatTimeAgo(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    const diffHours = Math.floor(
      (diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000),
    );
    if (diffDays > 0) return `${diffDays}d ${diffHours}h`;
    if (diffHours > 0) return `${diffHours}h ago`;
    return "Just now";
  } catch {
    return iso;
  }
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function nameToHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return Math.abs(h);
}

function sourceTagModifier(source: string): string {
  const normalized = source.trim().toLowerCase();
  if (normalized === "agent") return "kanban-source-tag--agent";
  if (normalized === "manual") return "kanban-source-tag--manual";
  return "kanban-source-tag--default";
}

function toYmd(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

type ActivityDatePreset = "today" | "month" | "year" | "custom";

function getActivityDatePreset(
  startDate: string,
  endDate: string,
): ActivityDatePreset {
  if (!startDate.trim() && !endDate.trim()) return "today";
  const now = new Date();
  const today = toYmd(now);
  if (startDate === today && (!endDate.trim() || endDate === today)) return "today";
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const monthEnd = toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  if (startDate === monthStart && endDate === monthEnd) return "month";
  const yearStart = `${now.getFullYear()}-01-01`;
  const yearEnd = `${now.getFullYear()}-12-31`;
  if (startDate === yearStart && endDate === yearEnd) return "year";
  return "custom";
}

function isActivityDateRangeInverted(startDate: string, endDate: string): boolean {
  const start = startDate.trim();
  const end = endDate.trim();
  if (!start || !end) return false;
  return start > end;
}

function normalizeActivityItem(raw: unknown, index: number): ActivityItem {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const idRaw = o.id ?? o.activity_id ?? `${index}`;
  const createdRaw = o.created_at ?? o.timestamp ?? o.date ?? "";
  const titleRaw =
    o.title ??
    o.event ??
    (o.actor_name && o.action
      ? `${String(o.actor_name)} · ${String(o.action)}`
      : o.action ?? o.type ?? "Activity");
  const descRaw =
    o.message ??
    o.description ??
    o.details ??
    o.summary ??
    (typeof o.payload === "string" ? o.payload : "");
  return {
    id: String(idRaw),
    title: String(titleRaw),
    description: String(descRaw || "—"),
    createdAt: String(createdRaw || ""),
  };
}

type ApiCandidate = {
  candidate_id?: number;
  id?: number;
  name: string;
  rating?: string;
  rating_color?: string | null;
  linkedin_profile_urls?: string;
  linkedin_profile_image_url?: string | null;
  profile_image_url?: string | null;
  candidate_status?: string;
  candidate_source?: string | null;
  application_status?: string | null;
  created_at?: string;
  comments?: CandidateCommentEntry[] | null;
  candidate_tags?: string[] | null;
  scrape_status?: string | null;
  scrape_error?: string | null;
};

function getCandidateId(api: ApiCandidate): number | undefined {
  if (api.candidate_id != null) return api.candidate_id;
  if (api.id != null)
    return typeof api.id === "number" ? api.id : parseInt(String(api.id), 10);
  return undefined;
}

function toCandidate(api: ApiCandidate, index: number): Candidate {
  const candidateId = getCandidateId(api);
  const id =
    candidateId != null
      ? String(candidateId)
      : `c-${api.name}-${api.created_at ?? index}-${index}`;
  return {
    id,
    candidateId,
    name: api.name ?? "",
    stage: statusToStage(api.candidate_status ?? "inbox"),
    company: "",
    rating: parseRating(api.rating),
    ratingColor: normalizeRatingColor(api.rating_color),
    source:
      (api.candidate_source ?? "")
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ") || "Unknown",
    time: formatTimeAgo(api.created_at ?? ""),
    initials: getInitials(api.name ?? ""),
    hue: nameToHue(api.name ?? ""),
    avatarUrl: pickCandidateProfileImageUrl({
      profile_image_url: api.profile_image_url,
      linkedin_profile_image_url: api.linkedin_profile_image_url,
      linkedin_profile_urls: api.linkedin_profile_urls,
    }),
    netTags: deriveCardTags(api.comments, api.candidate_tags),
    activityHint: activityHintFromComments(api.comments),
    comments: api.comments ?? null,
    applicationStatus: normalizeApplicationStatus(api.application_status),
    scrapeStatus: parseScrapeStatus(api.scrape_status),
    scrapeError: api.scrape_error ?? null,
  };
}

function mapApiCandidates(
  list: ApiCandidate[],
  mode: "active" | "rejected" | "underrated",
): Candidate[] {
  const mapped = list.map((candidate, index) => toCandidate(candidate, index));
  if (mode === "active") {
    return mapped.filter(
      (candidate) => !isTerminalApplicationStatus(candidate.applicationStatus),
    );
  }
  if (mode === "rejected") {
    return mapped.filter((candidate) =>
      isTerminalApplicationStatus(candidate.applicationStatus),
    );
  }
  return mapped;
}

function appendPromptText(basePrompt: string, userPrompt: string): string {
  const base = basePrompt.trim();
  const addition = userPrompt.trim();
  if (!addition) return base;
  if (!base) return addition;
  return `${base}\n\n${addition}`;
}

function mapVisibleStagesToBoardStages(visibleStages: string[]): BoardStage[] {
  const seen = new Set<string>();
  const result: BoardStage[] = [];
  for (const stageKey of visibleStages) {
    const trimmed = String(stageKey).trim();
    if (!trimmed) continue;
    const stage = resolveBoardStageFromApiKey(trimmed);
    if (seen.has(stage.id)) continue;
    seen.add(stage.id);
    result.push(stage);
  }
  return result;
}

function buildCandidatesByStage(
  stages: BoardStage[],
  candidates: Candidate[],
): Map<StageId, Candidate[]> {
  const map = new Map<StageId, Candidate[]>();
  for (const stage of stages) map.set(stage.id, []);
  for (const candidate of candidates) {
    if (!map.has(candidate.stage)) map.set(candidate.stage, []);
    map.get(candidate.stage)!.push(candidate);
  }
  return map;
}

function candidateMatchesSearch(candidate: Candidate, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    candidate.name.toLowerCase().includes(q) ||
    candidate.company.toLowerCase().includes(q) ||
    candidate.source.toLowerCase().includes(q) ||
    formatApplicationStatusLabel(candidate.applicationStatus)
      .toLowerCase()
      .includes(q) ||
    candidate.applicationStatus.toLowerCase().includes(q) ||
    candidate.netTags.some((tag) => tag.toLowerCase().includes(q)) ||
    (candidate.activityHint?.toLowerCase().includes(q) ?? false) ||
    candidate.id.includes(q) ||
    (candidate.candidateId != null && String(candidate.candidateId).includes(q))
  );
}

function filterCandidatesBySearch(
  candidates: Candidate[],
  query: string,
): Candidate[] {
  const q = query.trim();
  if (!q) return candidates;
  return candidates.filter((candidate) => candidateMatchesSearch(candidate, q));
}

export function KanbanBoardPage() {
  const { user } = useAuth();
  const canUpdateCandidateStatus =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const canAddCandidates =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const canUsePrepSheet =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const showCandidateSourceTag =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const showPipelineFilterCounts =
    user?.role === "admin" || user?.role === "recruiter";
  const canManageJobs =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const canOpenCandidateProfile = user?.role != null;
  /** Feedback holds the client's unedited words about a candidate — staff only.
   *  Mirrors require_admin_or_recruiter on GET /jobs/{job_id}/feedback. */
  const canViewJobFeedback =
    user?.role === "admin" || user?.role === "recruiter";
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedJobId, setSelectedJobId] = useState(
    () => searchParams.get("jobId")?.trim() ?? "",
  );
  const [selectedJobTitle, setSelectedJobTitle] = useState("");
  const [selectedJobClient, setSelectedJobClient] = useState("");
  const [selectedJobCompanyLogo, setSelectedJobCompanyLogo] = useState("");
  const [selectedJobDescription, setSelectedJobDescription] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [visibleStages, setVisibleStages] = useState<string[] | null>(null);
  const [visibleToAdmin, setVisibleToAdmin] = useState<string[] | null>(null);
  const fetchCandidatesSeqRef = useRef(0);
  const fetchedJobMetaForIdRef = useRef<string | null>(null);
  const fetchedFeedbackForIdRef = useRef<string | null>(null);
  const fetchedFeedbackCountForIdRef = useRef<string | null>(null);
  const suppressNextLocationRefreshRef = useRef(false);
  /** Job id we last wrote to the URL, while the URL catches up. */
  const pendingUrlJobIdRef = useRef<string | null>(null);
  const [prepSheetOpen, setPrepSheetOpen] = useState(false);
  const [prepSheetLoading, setPrepSheetLoading] = useState(false);
  const [prepSheetSaving, setPrepSheetSaving] = useState(false);
  const [prepSheetError, setPrepSheetError] = useState<string | null>(null);
  const [prepSheetPrompt, setPrepSheetPrompt] = useState<string>("");
  const [prepSheetInitialPrompt, setPrepSheetInitialPrompt] = useState<string>("");
  const [prepSheetTaskPrompt, setPrepSheetTaskPrompt] = useState<string>("");
  const [stageRecallOpen, setStageRecallOpen] = useState(false);
  const { push: pushToast } = useToast();
  const [viewMode, setViewMode] = useState<
    "overview" | "kanban" | "activity" | "feedback" | "pool"
  >("kanban");
  const [addFeedbackOpen, setAddFeedbackOpen] = useState(false);
  const [rescore, setRescore] = useState<RescoreState | null>(null);
  /** Whether the last poll saw a run going, so the board reloads once when it ends. */
  const rescoreWasRunningRef = useRef(false);
  const [feedbackItems, setFeedbackItems] =
    useState<JobFeedbackApiItem[]>(NO_FEEDBACK);
  const [feedbackTotal, setFeedbackTotal] = useState<number>(0);
  const [feedbackLimit, setFeedbackLimit] = useState<number>(50);
  const [feedbackOffset, setFeedbackOffset] = useState<number>(0);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [jdModalOpen, setJdModalOpen] = useState(false);
  const [pipelineFilter, setPipelineFilter] = useState<
    "active" | "rejected" | "underrated"
  >("active");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [rejectedCandidates, setRejectedCandidates] = useState<Candidate[]>([]);
  const [rejectedLoading, setRejectedLoading] = useState(false);
  const fetchRejectedSeqRef = useRef(0);
  const rejectedCacheReadyRef = useRef(false);
  const [underratedCandidates, setUnderratedCandidates] = useState<Candidate[]>(
    [],
  );
  const [underratedLoading, setUnderratedLoading] = useState(false);
  const fetchUnderratedSeqRef = useRef(0);
  const underratedCacheReadyRef = useRef(false);
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [activityTotal, setActivityTotal] = useState<number>(0);
  const [activityLimit, setActivityLimit] = useState<number>(50);
  const [activityOffset, setActivityOffset] = useState<number>(0);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityStartDate, setActivityStartDate] = useState("");
  const [activityEndDate, setActivityEndDate] = useState("");
  const [activityDateRangeError, setActivityDateRangeError] = useState<string | null>(
    null,
  );
  const [externalJobBatchIds, setExternalJobBatchIds] = useState<number[]>([]);
  const [activitySubView, setActivitySubView] = useState<"log" | "batches">("log");
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  const [batchTraces, setBatchTraces] = useState<LinkedInAgentTrace[]>([]);
  const [batchTracesLoading, setBatchTracesLoading] = useState(false);
  const [batchTracesError, setBatchTracesError] = useState<string | null>(null);
  const activityDatePreset = useMemo(
    () => getActivityDatePreset(activityStartDate, activityEndDate),
    [activityStartDate, activityEndDate],
  );
  const activityDateRangeInvalid = isActivityDateRangeInverted(
    activityStartDate,
    activityEndDate,
  );
  const activityDateRangeMessage =
    activityDateRangeError ??
    (activityDateRangeInvalid
      ? "Start date must be on or before the end date."
      : null);
  const [addCandidateModalOpen, setAddCandidateModalOpen] = useState(false);
  const [addCandidatePrefill, setAddCandidatePrefill] =
    useState<AddCandidatesPrefillState | null>(null);
  const [addCandidateRestore, setAddCandidateRestore] = useState(
    () =>
      (isReopenAddCandidateLocationState(location.state)
        ? location.state.addCandidateRestore
        : null),
  );
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobModalEditPayload, setJobModalEditPayload] =
    useState<JobFullResponse | null>(null);
  const [editLoadingJobId, setEditLoadingJobId] = useState<string | null>(null);

  const buildAddCandidatePrefill = useCallback((): AddCandidatesPrefillState | null => {
    if (!selectedJobId || !selectedJobTitle) return null;
    return {
      jobId: selectedJobId,
      jobTitle: selectedJobTitle,
      ...(selectedJobClient ? { jobClient: selectedJobClient } : {}),
      ...(selectedJobDescription ? { jobDescription: selectedJobDescription } : {}),
    };
  }, [selectedJobClient, selectedJobDescription, selectedJobId, selectedJobTitle]);

  const openAddCandidateModal = useCallback(() => {
    setAddCandidatePrefill(buildAddCandidatePrefill());
    setAddCandidateModalOpen(true);
  }, [buildAddCandidatePrefill]);

  const closeAddCandidateModal = useCallback(() => {
    setAddCandidateModalOpen(false);
    setAddCandidatePrefill(null);
    setAddCandidateRestore(null);
  }, []);

  const closeJobModal = useCallback(() => {
    setJobModalOpen(false);
    setJobModalEditPayload(null);
  }, []);

  // Labels only: JobSummaryOut carries no job_description, so reading one here
  // would write "" over whatever the Overview tab fetched. See the JD effect.
  const refreshSelectedJobMeta = useCallback(async () => {
    if (!selectedJobId || !user?.id) return;
    try {
      const res = await apiJson<{
        jobs?: Array<{
          job_id: number;
          job_title: string;
          client: string;
          company_logo_url?: string;
        }>;
      }>(`/jobs?user_uuid=${encodeURIComponent(user.id)}&page=0`);
      const j = res?.jobs?.find((x) => String(x.job_id) === selectedJobId);
      if (j) {
        setSelectedJobTitle(j.job_title);
        setSelectedJobClient(j.client);
        setSelectedJobCompanyLogo(j.company_logo_url ?? "");
      }
      fetchedJobMetaForIdRef.current = selectedJobId;
    } catch {
      // Keep existing labels if refresh fails.
    }
  }, [selectedJobId, user?.id]);

  // The /jobs list does not carry job_description, so the Overview tab fetches
  // the one job it is showing. Guarded on the id the way the other job-meta
  // fetches are, or it refires on every re-render.
  const fetchedOverviewJdForIdRef = useRef<string | null>(null);
  // Which job's brief is in flight, rather than a bare boolean: switching jobs
  // mid-request would otherwise let the first answer call the second one done.
  const [jdLoadingForId, setJdLoadingForId] = useState<string | null>(null);
  useEffect(() => {
    if (viewMode !== "overview" || !selectedJobId) return;
    if (fetchedOverviewJdForIdRef.current === selectedJobId) return;
    fetchedOverviewJdForIdRef.current = selectedJobId;
    const jobId = selectedJobId;
    setJdLoadingForId(jobId);
    apiJson<JobFullResponse>(`/jobs/${jobId}/full`)
      .then((data) => {
        // The dropdown may have moved on while this was in flight.
        if (fetchedOverviewJdForIdRef.current !== jobId) return;
        const jd = data?.job?.job_description;
        if (jd) setSelectedJobDescription(jd);
      })
      .catch(() => {
        // Leave whatever the dropdown gave us; the panel says when there is none.
        fetchedOverviewJdForIdRef.current = null;
      })
      .finally(() => {
        setJdLoadingForId((current) => (current === jobId ? null : current));
      });
  }, [selectedJobId, viewMode]);

  const handleEditJob = useCallback(async () => {
    if (!selectedJobId || !canManageJobs) return;
    setEditLoadingJobId(selectedJobId);
    try {
      const data = await apiJson<JobFullResponse>(`/jobs/${selectedJobId}/full`);
      setJobModalEditPayload(data);
      setJobModalOpen(true);
    } catch (err: unknown) {
      pushToast({
        title: "Could not open job editor",
        description:
          err instanceof Error
            ? err.message
            : "Failed to load job for editing",
      });
    } finally {
      setEditLoadingJobId(null);
    }
  }, [canManageJobs, pushToast, selectedJobId]);

  const pageHeaderActionsToolbar = useMemo(
    () => (
      <div className="page-header-jobs-tools">
        <div className="input-with-icon page-header-jobs-search">
          <Search className="h-4 w-4" aria-hidden />
          <Input
            type="search"
            placeholder="Search candidates…"
            value={candidateSearch}
            onChange={(e) => setCandidateSearch(e.target.value)}
            aria-label="Search candidates"
          />
        </div>
        {canAddCandidates ? (
          <Button size="md" onClick={openAddCandidateModal}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        ) : null}
      </div>
    ),
    [canAddCandidates, candidateSearch, openAddCandidateModal],
  );

  usePageHeaderActionsToolbar(pageHeaderActionsToolbar);

  const syncKanbanJobSearchParam = useCallback(
    (jobId: string) => {
      const trimmed = jobId.trim();
      // This is our own URL write, not a navigation. Without this the
      // location.key effect refetches the pipeline that selecting the job has
      // already refetched — the same three calls twice per dropdown change.
      suppressNextLocationRefreshRef.current = true;
      pendingUrlJobIdRef.current = trimmed;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) next.set("jobId", trimmed);
          else next.delete("jobId");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const applySelectedJob = useCallback(
    (
      jobId: string,
      meta?: {
        jobTitle?: string;
        client?: string;
        jobDescription?: string;
        companyLogoUrl?: string;
      },
    ) => {
      const trimmedJobId = jobId.trim();
      const isSameJob =
        trimmedJobId !== "" && trimmedJobId === selectedJobId.trim();

      if (!isSameJob) {
        // Prevent a brief "flash" of the previous job's candidates while the new job loads.
        setCandidates([]);
        // The brief on screen belongs to the job being left, and not every
        // caller below carries one for the job being opened.
        setSelectedJobDescription("");
        setVisibleStages(null);
        setRejectedCandidates([]);
        setUnderratedCandidates([]);
        rejectedCacheReadyRef.current = false;
        underratedCacheReadyRef.current = false;
        fetchedJobMetaForIdRef.current = null;
        setPipelineFilter("active");
        setCandidateSearch("");
        setCandidatesLoading(Boolean(trimmedJobId));
        // Update selectedJobId directly here so meta state and candidates
        // fetch both trigger in the same render cycle, avoiding a second
        // re-render (and second set of API calls) caused by the searchParams
        // useEffect below also calling setSelectedJobId.
        setSelectedJobId(jobId);
      }

      if (meta?.jobTitle != null) setSelectedJobTitle(meta.jobTitle);
      if (meta?.client != null) setSelectedJobClient(meta.client);
      if (meta?.jobDescription != null) {
        setSelectedJobDescription(meta.jobDescription);
      }
      if (meta?.companyLogoUrl != null) {
        setSelectedJobCompanyLogo(meta.companyLogoUrl);
      }
      syncKanbanJobSearchParam(jobId);
    },
    [selectedJobId, syncKanbanJobSearchParam],
  );

  useEffect(() => {
    const urlJobId = searchParams.get("jobId")?.trim() ?? "";
    // Keep in-memory selection when URL has no jobId (e.g. Jobs list → Kanban via location state).
    if (!urlJobId) {
      // Nothing can still be pending against a URL that carries no job, and a
      // stale value here would block every later URL → state sync.
      pendingUrlJobIdRef.current = null;
      return;
    }
    // While a selection we made is still propagating to the URL, the URL still
    // reports the previous job. Acting on it would revert the selection and then
    // re-apply it — three settles of selectedJobId, and one fetch cycle each.
    if (pendingUrlJobIdRef.current !== null) {
      if (urlJobId !== pendingUrlJobIdRef.current) return;
      pendingUrlJobIdRef.current = null;
    }
    if (urlJobId !== selectedJobId) {
      setSelectedJobId(urlJobId);
    }
  }, [searchParams, selectedJobId]);

  useEffect(() => {
    if (!addCandidateModalOpen && !jobModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [addCandidateModalOpen, jobModalOpen]);

  useEffect(() => {
    if (!isReopenAddCandidateLocationState(location.state)) return;
    const { addCandidateRestore: restore, kanbanJob } = location.state;
    setAddCandidateRestore(restore);
    setAddCandidatePrefill({
      jobId: restore.evaluateJobId,
      jobTitle: restore.evaluateJobTitle,
      ...(restore.evaluateJobClient ? { jobClient: restore.evaluateJobClient } : {}),
      ...(restore.evaluateJobDescription
        ? { jobDescription: restore.evaluateJobDescription }
        : {}),
    });
    setAddCandidateModalOpen(true);
    if (kanbanJob?.job_id) {
      applySelectedJob(String(kanbanJob.job_id), {
        jobTitle: kanbanJob.job_title,
        client: kanbanJob.client,
        jobDescription: kanbanJob.job_description,
        companyLogoUrl: kanbanJob.company_logo_url,
      });
    }
    navigate(location.pathname, {
      replace: true,
      state: kanbanJob ? { kanbanJob } : null,
    });
  }, [applySelectedJob, location.pathname, location.state, navigate]);

  useEffect(() => {
    const state = (location.state as KanbanJobLocationState | null) ?? null;
    const kj = state?.kanbanJob;
    const openCandidateProfile = state?.openCandidateProfile;
    if (!kj?.job_id && !openCandidateProfile?.candidate_id) return;
    if (kj?.job_id) {
      applySelectedJob(String(kj.job_id), {
        jobTitle: kj.job_title ?? "",
        client: kj.client ?? "",
        jobDescription: kj.job_description,
        companyLogoUrl: kj.company_logo_url,
      });
    }
    if (state?.showRejectedCandidates) {
      setPipelineFilter("rejected");
    } else if (state?.showUnderratedCandidates) {
      setPipelineFilter("underrated");
    }
    if (openCandidateProfile?.candidate_id) {
      const nextTab = openCandidateProfile.initial_tab;
      const tab: TabId | undefined =
        nextTab === "messages" ||
        nextTab === "comments" ||
        nextTab === "evaluation"
          ? nextTab
          : undefined;
      navigate(
        buildCandidateDetailsPath(openCandidateProfile.candidate_id, {
          jobId: kj?.job_id ? String(kj.job_id) : undefined,
          tab,
          requestType: openCandidateProfile.request_type,
          scheduledInterviewAt: openCandidateProfile.scheduled_interview_at,
        }),
        {
          replace: true,
          state: {
            candidateReturnTo: {
              pathname: "/candidates",
              ...(kj
                ? {
                    kanbanJob: kj,
                  }
                : {}),
            },
          } satisfies { candidateReturnTo: CandidateDetailsReturnTo },
        },
      );
      return;
    }
    const nextSearch = new URLSearchParams(location.search);
    if (kj?.job_id) nextSearch.set("jobId", String(kj.job_id));
    const search = nextSearch.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : "",
      },
      {
        replace: true,
        state: state?.showRejectedCandidates
          ? { showRejectedCandidates: true }
          : state?.showUnderratedCandidates
            ? { showUnderratedCandidates: true }
            : null,
      },
    );
  }, [applySelectedJob, location.pathname, location.search, location.state, navigate]);

  // Browser back from candidate details often lands on a history entry without
  // jobId/state. Restore the last board return target from sessionStorage.
  useEffect(() => {
    if (selectedJobId.trim()) return;
    if (searchParams.get("jobId")?.trim()) return;
    const state = (location.state as KanbanJobLocationState | null) ?? null;
    if (state?.kanbanJob?.job_id) return;

    const stored = consumeKanbanCandidateReturnTo();
    if (!stored?.kanbanJob?.job_id) return;
    if (stored.pathname !== "/candidates") return;

    applySelectedJob(String(stored.kanbanJob.job_id), {
      jobTitle: stored.kanbanJob.job_title ?? "",
      client: stored.kanbanJob.client ?? "",
      jobDescription: stored.kanbanJob.job_description,
      companyLogoUrl: stored.kanbanJob.company_logo_url,
    });
    if (stored.showRejectedCandidates) setPipelineFilter("rejected");
    else if (stored.showUnderratedCandidates) setPipelineFilter("underrated");
  }, [
    applySelectedJob,
    location.state,
    searchParams,
    selectedJobId,
  ]);

  useEffect(() => {
    if (!selectedJobId || !user?.id) return;
    if (fetchedJobMetaForIdRef.current === selectedJobId) return;
    let cancelled = false;
    apiJson<{
      jobs?: Array<{
        job_id: number;
        job_title: string;
        client: string;
        company_logo_url?: string;
      }>;
    }>(`/jobs?user_uuid=${encodeURIComponent(user.id)}&page=0`)
      .then((res) => {
        if (cancelled) return;
        fetchedJobMetaForIdRef.current = selectedJobId;
        const list = res?.jobs ?? [];
        const j = list.find((x) => String(x.job_id) === selectedJobId);
        if (j) {
          // Labels only, as in refreshSelectedJobMeta: this list is slower than
          // the Overview tab's own fetch, so writing a description from it
          // wiped the brief the moment the list landed.
          setSelectedJobTitle(j.job_title);
          setSelectedJobClient(j.client);
          setSelectedJobCompanyLogo(j.company_logo_url ?? "");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedJobId, user?.id]);

  const openCandidateProfilePage = useCallback(
    (candidateId: string, options?: { tab?: TabId; jobId?: string }) => {
      if (!canOpenCandidateProfile) return;
      const card =
        candidates.find((c) => c.id === candidateId) ??
        rejectedCandidates.find((c) => c.id === candidateId) ??
        underratedCandidates.find((c) => c.id === candidateId);
      const numericId =
        card?.candidateId ??
        (/^\d+$/.test(candidateId) ? Number.parseInt(candidateId, 10) : null);
      if (numericId == null || !Number.isFinite(numericId)) return;
      const kanbanJob = buildKanbanReturnJobState({
        jobId: selectedJobId,
        jobTitle: selectedJobTitle,
        jobClient: selectedJobClient,
        jobDescription: selectedJobDescription,
        companyLogoUrl: selectedJobCompanyLogo,
      });
      const candidateReturnTo: CandidateDetailsReturnTo = {
        pathname: "/candidates",
        ...(kanbanJob ? { kanbanJob } : {}),
        ...(pipelineFilter === "rejected"
          ? { showRejectedCandidates: true }
          : {}),
        ...(pipelineFilter === "underrated"
          ? { showUnderratedCandidates: true }
          : {}),
      };
      persistKanbanCandidateReturnTo(candidateReturnTo);

      // Keep jobId on the board history entry so browser-back restores selection.
      const boardSearch = new URLSearchParams(location.search);
      if (selectedJobId.trim()) boardSearch.set("jobId", selectedJobId.trim());
      else boardSearch.delete("jobId");
      const boardSearchStr = boardSearch.toString();
      const currentSearchStr = location.search.startsWith("?")
        ? location.search.slice(1)
        : location.search;
      if (boardSearchStr !== currentSearchStr) {
        navigate(
          {
            pathname: location.pathname,
            search: boardSearchStr ? `?${boardSearchStr}` : "",
          },
          { replace: true },
        );
      }

      navigate(
        buildCandidateDetailsPath(numericId, {
          // A pool suggestion's row belongs to another job; the details page loads
          // whichever job is named here.
          jobId: options?.jobId || selectedJobId || undefined,
          tab: options?.tab,
          source:
            card?.source && card.source !== "Unknown"
              ? card.source
              : undefined,
          stageTime: card?.time || undefined,
        }),
        {
          state: { candidateReturnTo },
        },
      );
    },
    [
      canOpenCandidateProfile,
      candidates,
      location.pathname,
      location.search,
      navigate,
      pipelineFilter,
      rejectedCandidates,
      selectedJobClient,
      selectedJobCompanyLogo,
      selectedJobDescription,
      selectedJobId,
      selectedJobTitle,
      underratedCandidates,
    ],
  );

  const activeCandidates = candidates;
  const hasCandidateSearch = candidateSearch.trim().length > 0;
  const filteredActiveCandidates = useMemo(
    () => filterCandidatesBySearch(candidates, candidateSearch),
    [candidateSearch, candidates],
  );
  const filteredRejectedCandidates = useMemo(
    () => filterCandidatesBySearch(rejectedCandidates, candidateSearch),
    [candidateSearch, rejectedCandidates],
  );
  const filteredUnderratedCandidates = useMemo(
    () => filterCandidatesBySearch(underratedCandidates, candidateSearch),
    [candidateSearch, underratedCandidates],
  );

  const stagesForBoard = useMemo(() => {
    const defaultStages: BoardStage[] = STAGES.map((stage) => ({ ...stage }));

    if (user?.role === "admin") {
      if (visibleToAdmin?.length) {
        return mapVisibleStagesToBoardStages(visibleToAdmin);
      }
      return defaultStages;
    }

    if (user?.role && isCompanyScopedRole(user.role as UserRole)) {
      if (visibleStages?.length) {
        return mapVisibleStagesToBoardStages(visibleStages);
      }
      return [];
    }

    return defaultStages;
  }, [user?.role, visibleStages, visibleToAdmin]);

  const byStage = useMemo(() => {
    return buildCandidatesByStage(stagesForBoard, filteredActiveCandidates);
  }, [filteredActiveCandidates, stagesForBoard]);

  const rejectedByStage = useMemo(
    () => buildCandidatesByStage(stagesForBoard, filteredRejectedCandidates),
    [filteredRejectedCandidates, stagesForBoard],
  );

  const underratedByStage = useMemo(
    () => buildCandidatesByStage(stagesForBoard, filteredUnderratedCandidates),
    [filteredUnderratedCandidates, stagesForBoard],
  );

  const pipelineStages = stagesForBoard;
  const pipelineByStage =
    pipelineFilter === "rejected"
      ? rejectedByStage
      : pipelineFilter === "underrated"
        ? underratedByStage
        : byStage;
  const pipelineCandidates =
    pipelineFilter === "rejected"
      ? filteredRejectedCandidates
      : pipelineFilter === "underrated"
        ? filteredUnderratedCandidates
        : filteredActiveCandidates;
  const pipelineCandidatesUnfiltered =
    pipelineFilter === "rejected"
      ? rejectedCandidates
      : pipelineFilter === "underrated"
        ? underratedCandidates
        : activeCandidates;
  const firstInterviewCount = useMemo(() => {
    const source =
      pipelineFilter === "rejected"
        ? rejectedCandidates
        : pipelineFilter === "underrated"
          ? underratedCandidates
          : activeCandidates;
    return source.filter((candidate) => candidate.stage === "first").length;
  }, [
    activeCandidates,
    pipelineFilter,
    rejectedCandidates,
    underratedCandidates,
  ]);

  const fetchPrepSheetPrompt = useCallback(async (jobIdNum: number) => {
    setPrepSheetLoading(true);
    setPrepSheetError(null);
    try {
      const res = await apiJson<{
        initial_prompt?: string;
        task_prompt?: string;
      }>(`/prep-sheets/prompt/${jobIdNum}`);

      setPrepSheetInitialPrompt(res?.initial_prompt?.trim() || "");
      setPrepSheetTaskPrompt(res?.task_prompt?.trim() || "");
      setPrepSheetPrompt("");
    } catch (err: any) {
      setPrepSheetError(err?.message ?? "Failed to load prep sheet prompt");
      setPrepSheetInitialPrompt("");
      setPrepSheetTaskPrompt("");
      setPrepSheetPrompt("");
    } finally {
      setPrepSheetLoading(false);
    }
  }, []);

  const openPrepSheet = useCallback(() => {
    setPrepSheetError(null);
    setPrepSheetOpen(true);
    if (!selectedJobId || !/^\d+$/.test(selectedJobId)) {
      setPrepSheetError("Please select a job first.");
      return;
    }
    setPrepSheetPrompt("");
    setPrepSheetInitialPrompt("");
    setPrepSheetTaskPrompt("");
    void fetchPrepSheetPrompt(parseInt(selectedJobId, 10));
  }, [fetchPrepSheetPrompt, selectedJobId]);

  const savePrepSheet = useCallback(async () => {
    if (!selectedJobId || !/^\d+$/.test(selectedJobId)) {
      setPrepSheetError("Please select a job first.");
      return;
    }
    const jobIdNum = parseInt(selectedJobId, 10);
    const updatedTaskPrompt = appendPromptText(prepSheetTaskPrompt, prepSheetPrompt);
    setPrepSheetSaving(true);
    setPrepSheetError(null);
    try {
      await apiJson(`/prep-sheets/prompt`, {
        method: "POST",
        body: JSON.stringify({
          job_id: jobIdNum,
          data: {
            initial_prompt: prepSheetInitialPrompt,
            task_prompt: updatedTaskPrompt,
          },
        }),
      });
      setPrepSheetOpen(false);
    } catch (err: any) {
      setPrepSheetError(err?.message ?? "Failed to save prep sheet");
    } finally {
      setPrepSheetSaving(false);
    }
  }, [prepSheetInitialPrompt, prepSheetPrompt, prepSheetTaskPrompt, selectedJobId]);

  const fetchCandidates = useCallback(async (options?: { background?: boolean }) => {
    if (!selectedJobId) {
      setCandidates([]);
      setVisibleStages(null);
      setVisibleToAdmin(null);
      return;
    }
    const seq = ++fetchCandidatesSeqRef.current;
    const jobIdAtStart = selectedJobId;
    // A background re-read (polling a pending scrape) keeps the board on screen.
    if (!options?.background) setCandidatesLoading(true);
    try {
      const res = await apiJson<{
        candidates?: ApiCandidate[];
        visible_stages?: string[];
        visible_to_admin?: string[];
      }>(
        `/jobs/${selectedJobId}/candidates`,
      );
      // Ignore stale responses (e.g. user switched jobs mid-request).
      if (seq !== fetchCandidatesSeqRef.current || jobIdAtStart !== selectedJobId) return;
      const list = res?.candidates ?? [];
      setCandidates(mapApiCandidates(list, "active"));
      setVisibleStages(
        Array.isArray(res?.visible_stages)
          ? res.visible_stages.map(String).filter(Boolean)
          : null,
      );
      setVisibleToAdmin(
        Array.isArray(res?.visible_to_admin)
          ? res.visible_to_admin.map(String).filter(Boolean)
          : null,
      );
    } catch {
      if (seq !== fetchCandidatesSeqRef.current || jobIdAtStart !== selectedJobId) return;
      setCandidates([]);
      setVisibleStages(null);
      setVisibleToAdmin(null);
    } finally {
      if (seq !== fetchCandidatesSeqRef.current || jobIdAtStart !== selectedJobId) return;
      setCandidatesLoading(false);
    }
  }, [selectedJobId]);

  const fetchRejectedCandidates = useCallback(
    async (options?: { background?: boolean }) => {
      if (!selectedJobId) {
        setRejectedCandidates([]);
        rejectedCacheReadyRef.current = false;
        return;
      }
      if (!options?.background || !rejectedCacheReadyRef.current) {
        setRejectedLoading(true);
      }
      const seq = ++fetchRejectedSeqRef.current;
      const jobIdAtStart = selectedJobId;
      try {
        const res = await apiJson<{
          candidates?: ApiCandidate[];
          visible_stages?: string[];
        }>(`/jobs/${selectedJobId}/candidates?rejected=true`);
        if (seq !== fetchRejectedSeqRef.current || jobIdAtStart !== selectedJobId) return;
        const list = res?.candidates ?? [];
        setRejectedCandidates(mapApiCandidates(list, "rejected"));
        rejectedCacheReadyRef.current = true;
      } catch {
        if (seq !== fetchRejectedSeqRef.current || jobIdAtStart !== selectedJobId) return;
        setRejectedCandidates([]);
        rejectedCacheReadyRef.current = false;
      } finally {
        if (seq !== fetchRejectedSeqRef.current || jobIdAtStart !== selectedJobId) return;
        setRejectedLoading(false);
      }
    },
    [selectedJobId],
  );

  const fetchUnderratedCandidates = useCallback(
    async (options?: { background?: boolean }) => {
      if (!selectedJobId) {
        setUnderratedCandidates([]);
        underratedCacheReadyRef.current = false;
        return;
      }
      if (!options?.background || !underratedCacheReadyRef.current) {
        setUnderratedLoading(true);
      }
      const seq = ++fetchUnderratedSeqRef.current;
      const jobIdAtStart = selectedJobId;
      try {
        const res = await apiJson<{
          candidates?: ApiCandidate[];
          visible_stages?: string[];
        }>(`/jobs/${selectedJobId}/candidates?underrated=true`);
        if (
          seq !== fetchUnderratedSeqRef.current ||
          jobIdAtStart !== selectedJobId
        )
          return;
        const list = res?.candidates ?? [];
        setUnderratedCandidates(mapApiCandidates(list, "underrated"));
        underratedCacheReadyRef.current = true;
      } catch {
        if (
          seq !== fetchUnderratedSeqRef.current ||
          jobIdAtStart !== selectedJobId
        )
          return;
        setUnderratedCandidates([]);
        underratedCacheReadyRef.current = false;
      } finally {
        if (
          seq !== fetchUnderratedSeqRef.current ||
          jobIdAtStart !== selectedJobId
        )
          return;
        setUnderratedLoading(false);
      }
    },
    [selectedJobId],
  );

  const refreshPipelineData = useCallback(() => {
    if (!selectedJobId) return;
    rejectedCacheReadyRef.current = false;
    underratedCacheReadyRef.current = false;
    void fetchCandidates();
    void fetchRejectedCandidates({ background: true });
    void fetchUnderratedCandidates({ background: true });
  }, [
    fetchCandidates,
    fetchRejectedCandidates,
    fetchUnderratedCandidates,
    selectedJobId,
  ]);

  const refreshPipelineDataRef = useRef(refreshPipelineData);
  refreshPipelineDataRef.current = refreshPipelineData;

  // Cards added from the Chrome extension show before their profile is scraped. Re-read
  // the board until none is pending, so each one fills in or turns failed by itself. A
  // scraped card can be rated into Underrated, so that list is re-read too.
  const hasPendingScrape = candidates.some((c) => c.scrapeStatus === "pending");
  useEffect(() => {
    if (!hasPendingScrape) return;
    const timer = setInterval(() => {
      void fetchCandidates({ background: true });
      void fetchUnderratedCandidates({ background: true });
    }, SCRAPE_POLL_MS);
    return () => clearInterval(timer);
  }, [hasPendingScrape, fetchCandidates, fetchUnderratedCandidates]);

  const handleRescrape = useCallback(
    async (candidateId: number) => {
      // Show it pending at once; the poll above then follows it.
      setCandidates((prev) =>
        prev.map((c) =>
          c.candidateId === candidateId
            ? { ...c, scrapeStatus: "pending", scrapeError: null }
            : c,
        ),
      );
      try {
        await apiJson(`/candidates/${candidateId}/rescrape`, { method: "POST" });
      } catch (err: unknown) {
        pushToast({
          title: "Could not rescrape",
          description:
            err instanceof Error ? err.message : "The profile could not be queued again.",
        });
      }
      void fetchCandidates({ background: true });
    },
    [fetchCandidates, pushToast],
  );

  const hasHandledInitialLocationKeyRef = useRef(false);
  const prevLocationKeyRef = useRef(location.key);
  useEffect(() => {
    if (!hasHandledInitialLocationKeyRef.current) {
      hasHandledInitialLocationKeyRef.current = true;
      return;
    }
    if (prevLocationKeyRef.current === location.key) return;
    prevLocationKeyRef.current = location.key;
    if (suppressNextLocationRefreshRef.current) {
      suppressNextLocationRefreshRef.current = false;
      return;
    }
    refreshPipelineDataRef.current();
  }, [location.key]);

  const fetchCandidatesRef = useRef(fetchCandidates);
  fetchCandidatesRef.current = fetchCandidates;
  const fetchRejectedCandidatesRef = useRef(fetchRejectedCandidates);
  fetchRejectedCandidatesRef.current = fetchRejectedCandidates;
  const fetchUnderratedCandidatesRef = useRef(fetchUnderratedCandidates);
  fetchUnderratedCandidatesRef.current = fetchUnderratedCandidates;

  useEffect(() => {
    if (!selectedJobId) {
      setCandidates([]);
      setVisibleStages(null);
      setRejectedCandidates([]);
      setUnderratedCandidates([]);
      rejectedCacheReadyRef.current = false;
      underratedCacheReadyRef.current = false;
      setPipelineFilter("active");
      setCandidateSearch("");
      return;
    }
    void fetchCandidatesRef.current();
    void fetchRejectedCandidatesRef.current({ background: true });
    void fetchUnderratedCandidatesRef.current({ background: true });
  }, [selectedJobId]);

  const onStageChange = useCallback(
    (candidateId: string, newStageId: StageId) => {
      if (!canUpdateCandidateStatus) return;
      const fromRejected = rejectedCandidates.some((x) => x.id === candidateId);
      const fromUnderrated = underratedCandidates.some(
        (x) => x.id === candidateId,
      );
      const c = fromRejected
        ? rejectedCandidates.find((x) => x.id === candidateId)
        : fromUnderrated
          ? underratedCandidates.find((x) => x.id === candidateId)
          : candidates.find((x) => x.id === candidateId);
      if (!c || c.stage === newStageId) return;

      const updateCandidates = fromRejected
        ? setRejectedCandidates
        : fromUnderrated
          ? setUnderratedCandidates
          : setCandidates;

      updateCandidates((prev) =>
        prev.map((x) =>
          x.id === candidateId
            ? { ...x, stage: newStageId, statusUpdating: true }
            : x,
        ),
      );

      const apiCandidateId =
        c.candidateId ?? (c.id.match(/^\d+$/) ? parseInt(c.id, 10) : null);
      if (apiCandidateId != null) {
        apiJson<Partial<ApiCandidate> & { candidate_status?: string }>(
          `/candidates/${apiCandidateId}/status`,
          {
            method: "PATCH",
            body: JSON.stringify({
              new_status: toPipelineStageApiStatus(newStageId),
              ...(user?.id ? { user_uuid: user.id } : {}),
            }),
          },
        )
          .then((patch) => {
            if (patch == null || typeof patch !== "object") return;
            updateCandidates((prev) =>
              prev.map((x) => {
                if (x.id !== candidateId) return x;
                const stage =
                  patch.candidate_status != null
                    ? statusToStage(patch.candidate_status)
                    : x.stage;
                const hasCommentsOrTags =
                  patch.comments !== undefined ||
                  patch.candidate_tags !== undefined;
                return {
                  ...x,
                  stage,
                  statusUpdating: false,
                  ...(hasCommentsOrTags
                    ? {
                        netTags: deriveCardTags(
                          patch.comments ?? null,
                          patch.candidate_tags ?? null,
                        ),
                        activityHint: activityHintFromComments(
                          patch.comments ?? undefined,
                        ),
                        comments: patch.comments ?? null,
                      }
                    : {}),
                };
              }),
            );
          })
          .catch(() => {
            updateCandidates((prev) =>
              prev.map((x) =>
                x.id === candidateId
                  ? { ...x, stage: c.stage, statusUpdating: false }
                  : x,
              ),
            );
          });
      } else {
        updateCandidates((prev) =>
          prev.map((x) =>
            x.id === candidateId ? { ...x, statusUpdating: false } : x,
          ),
        );
      }
    },
    [canUpdateCandidateStatus, candidates, rejectedCandidates, underratedCandidates, user?.id],
  );

  // `nextOffset` is always explicit so this callback never closes over
  // feedbackOffset — otherwise the effect below would refire on every page turn.
  const fetchFeedback = useCallback(
    async (nextOffset: number) => {
      if (!selectedJobId) return;
      setFeedbackLoading(true);
      setFeedbackError(null);
      try {
        const effectiveOffset = Math.max(0, nextOffset);
        const params = new URLSearchParams();
        params.set("limit", String(feedbackLimit));
        params.set("offset", String(effectiveOffset));
        const res = await apiJson<JobFeedbackApiResponse>(
          `/jobs/${selectedJobId}/feedback?${params.toString()}`,
        );
        const list = Array.isArray(res?.items) ? res.items : [];
        setFeedbackItems(list);
        setFeedbackTotal(
          typeof res?.total === "number" ? res.total : list.length,
        );
        setFeedbackOffset(
          typeof res?.offset === "number" ? res.offset : effectiveOffset,
        );
        if (typeof res?.limit === "number") setFeedbackLimit(res.limit);
        // This response carried the total, so the count-only effect has nothing
        // left to fetch for this job.
        fetchedFeedbackCountForIdRef.current = selectedJobId;
      } catch (e) {
        setFeedbackError(
          e instanceof Error ? e.message : "Failed to load feedback",
        );
        setFeedbackItems(NO_FEEDBACK);
        setFeedbackTotal(0);
        // Let the count-only effect refill the badge: failing to list the rows
        // says nothing about how many of them there are.
        fetchedFeedbackCountForIdRef.current = null;
      } finally {
        setFeedbackLoading(false);
      }
    },
    [feedbackLimit, selectedJobId],
  );

  /** Feedback the server says may shape the brief. The rule lives there so the
   *  ignored reject reasons are listed in exactly one place. */
  // Re-scoring state for the selected job. Polls only while a run is going, so an
  // idle board makes one call per job change.
  useEffect(() => {
    if (!selectedJobId || !canViewJobFeedback) {
      setRescore(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    rescoreWasRunningRef.current = false;

    const load = () => {
      apiJson<RescoreState>(`/jobs/${selectedJobId}/rescore`)
        .then((d) => {
          if (cancelled) return;
          setRescore(d);
          // A run changes ratings and statuses as it goes, so the moment one ends the
          // cards under the banner are stale. Once, on the change — not every poll,
          // which would refetch three endpoints every five seconds.
          const running = d?.status === "running";
          if (rescoreWasRunningRef.current && !running) {
            refreshPipelineDataRef.current();
          }
          rescoreWasRunningRef.current = running;
          if (running) timer = setTimeout(load, RESCORE_POLL_MS);
        })
        .catch(() => {
          // The banner is an extra; the board must not break without it.
          if (!cancelled) setRescore(null);
        });
    };
    load();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [selectedJobId, canViewJobFeedback]);

  /** What the banner says, or null when there is nothing to report. */
  const rescoreBanner = useMemo(() => {
    if (!rescore || !selectedJobId || !rescore.status) return null;

    if (rescore.status === "running") {
      const done = rescore.scored + rescore.failed + rescore.skipped;
      return {
        title: `Re-scoring ${rescore.total} candidate${rescore.total === 1 ? "" : "s"}`,
        detail: `${done} of ${rescore.total} done. Ratings and statuses change as it goes.`,
        dismissable: false,
      };
    }

    // A finished run is reported once. Dismissing it is the only way it clears, so a
    // recruiter cannot miss that statuses moved while they were elsewhere.
    if (rescore.acknowledged) return null;

    if (rescore.status === "failed" && rescore.scored === 0) {
      return {
        title: "Re-scoring did not finish",
        detail:
          rescore.error_message ||
          "Nothing was changed. Start it again from the Overview tab.",
        dismissable: true,
      };
    }

    const moves: string[] = [];
    if (rescore.moved_to_in_consideration > 0) {
      moves.push(
        `${rescore.moved_to_in_consideration} moved from Underrated to In consideration`,
      );
    }
    if (rescore.moved_to_underrated > 0) {
      moves.push(
        `${rescore.moved_to_underrated} moved from In consideration to Underrated`,
      );
    }

    return {
      title: `${rescore.scored} candidate${rescore.scored === 1 ? "" : "s"} re-scored`,
      detail: [
        moves.length > 0 ? `${moves.join(" and ")}.` : "No one changed status.",
        rescore.failed > 0
          ? `${rescore.failed} could not be re-scored.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      dismissable: true,
    };
  }, [rescore, selectedJobId]);

  const dismissRescore = useCallback(async () => {
    if (!selectedJobId) return;
    try {
      const next = await apiJson<RescoreState>(
        `/jobs/${selectedJobId}/rescore/acknowledge`,
        { method: "POST", body: JSON.stringify({ user_uuid: user?.id ?? "" }) },
      );
      setRescore(next);
    } catch {
      // The banner is an extra; failing to put it away must not break the board. It
      // comes back on the next load, which is the honest outcome.
      setRescore(null);
    }
  }, [selectedJobId, user?.id]);

  const jdSourceNotes = useMemo<JdSourceNote[]>(
    () =>
      feedbackItems
        .filter((f) => f.can_shape_jd)
        .map((f) => ({
          id: f.id,
          kind: f.kind,
          title: f.title,
          candidateName: f.candidate_name,
          rejectionNote: (f.rejection_note ?? "").trim(),
          jobNote: f.job_note?.trim() || null,
          createdAt: f.created_at,
        })),
    [feedbackItems],
  );

  /** Just the number for the tab badge — `count_only` reads no feedback rows. */
  const fetchFeedbackCount = useCallback(async () => {
    if (!selectedJobId) return;
    try {
      const res = await apiJson<JobFeedbackApiResponse>(
        `/jobs/${selectedJobId}/feedback?count_only=true`,
      );
      if (typeof res?.total === "number") setFeedbackTotal(res.total);
    } catch {
      // A badge is not worth an error panel over; the tab still opens and the
      // list below reports its own failures.
    }
  }, [selectedJobId]);

  // A job switch must not leave the previous job's count on the tab, or its
  // notes in the table, while the next load is in flight. Every value here is
  // already its cleared state on mount, so this costs no render then.
  useEffect(() => {
    setFeedbackItems(NO_FEEDBACK);
    setFeedbackTotal(0);
    setFeedbackOffset(0);
    setFeedbackError(null);
  }, [selectedJobId]);

  // The badge needs the number before anyone opens the tab, so this runs on job
  // change. Skipped while the tab is open because the row fetch below returns
  // the same total. The page re-renders several times per job change, so guard
  // on the job id the way the job-meta effect above does — otherwise this fires
  // once per re-render.
  useEffect(() => {
    if (viewMode === "feedback" || viewMode === "overview") return;
    if (!canViewJobFeedback || !selectedJobId) return;
    if (fetchedFeedbackCountForIdRef.current === selectedJobId) return;
    fetchedFeedbackCountForIdRef.current = selectedJobId;
    void fetchFeedbackCount();
  }, [selectedJobId, viewMode, canViewJobFeedback, fetchFeedbackCount]);

  // Sole fetch path for the rows, which load only once the tab is opened.
  // Guarded on the job id for the same reason as the count above.
  useEffect(() => {
    if ((viewMode !== "feedback" && viewMode !== "overview") || !canViewJobFeedback || !selectedJobId)
      return;
    if (fetchedFeedbackForIdRef.current === selectedJobId) return;
    fetchedFeedbackForIdRef.current = selectedJobId;
    void fetchFeedback(0);
  }, [selectedJobId, viewMode, canViewJobFeedback, fetchFeedback]);

  const fetchActivity = useCallback(
    async (startDate?: string, endDate?: string, nextOffset?: number) => {
      if (
        startDate?.trim() &&
        endDate?.trim() &&
        isActivityDateRangeInverted(startDate, endDate)
      ) {
        return;
      }
      setActivityLoading(true);
      setActivityError(null);
      try {
        const effectiveOffset =
          typeof nextOffset === "number" && Number.isFinite(nextOffset)
            ? Math.max(0, nextOffset)
            : activityOffset;
        const params = new URLSearchParams();
        params.set("limit", String(activityLimit));
        params.set("offset", String(effectiveOffset));
        if (user?.id) params.set("user_uuid", user.id);
        if (startDate?.trim()) params.set("start_date", startDate.trim());
        if (endDate?.trim()) params.set("end_date", endDate.trim());
        const suffix = params.toString() ? `?${params.toString()}` : "";
        const res = await apiJson<unknown>(`/activity${suffix}`);
        const list = Array.isArray(res)
          ? res
          : res &&
              typeof res === "object" &&
              Array.isArray((res as { items?: unknown[] }).items)
            ? (res as { items: unknown[] }).items
            : res &&
                  typeof res === "object" &&
                  Array.isArray((res as { activities?: unknown[] }).activities)
              ? (res as { activities: unknown[] }).activities
              : [];
        const total =
          res &&
          typeof res === "object" &&
          typeof (res as { total?: unknown }).total === "number"
            ? (res as { total: number }).total
            : list.length;
        const serverLimit =
          res &&
          typeof res === "object" &&
          typeof (res as { limit?: unknown }).limit === "number"
            ? (res as { limit: number }).limit
            : activityLimit;
        const serverOffset =
          res &&
          typeof res === "object" &&
          typeof (res as { offset?: unknown }).offset === "number"
            ? (res as { offset: number }).offset
            : effectiveOffset;
        setActivityLimit(serverLimit);
        setActivityOffset(serverOffset);
        setActivityTotal(total);
        setActivityItems(list.map((item, i) => normalizeActivityItem(item, i)));
        const batchIdsRaw =
          res &&
          typeof res === "object" &&
          Array.isArray(
            (res as { external_job_batch_ids?: unknown }).external_job_batch_ids,
          )
            ? (res as { external_job_batch_ids: unknown[] }).external_job_batch_ids
            : [];
        const batchIds = batchIdsRaw
          .map((id) => Number(id))
          .filter((id) => Number.isFinite(id));
        setExternalJobBatchIds(batchIds);
        if (batchIds.length === 0) {
          setActivitySubView("log");
          setSelectedBatchId(null);
          setBatchTraces([]);
          setBatchTracesError(null);
        }
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to load activity";
        setActivityError(msg);
        setActivityTotal(0);
        setActivityItems([]);
        setExternalJobBatchIds([]);
      } finally {
        setActivityLoading(false);
      }
    },
    [activityLimit, activityOffset, user?.id],
  );

  const fetchBatchTraces = useCallback(async (batchId: number) => {
    setSelectedBatchId(batchId);
    setBatchTracesLoading(true);
    setBatchTracesError(null);
    setBatchTraces([]);
    try {
      const traces = await fetchLinkedInAgentTraces(batchId);
      setBatchTraces(traces);
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to load agent traces";
      setBatchTracesError(msg);
    } finally {
      setBatchTracesLoading(false);
    }
  }, []);

  const switchToActivityLog = useCallback(() => {
    setActivitySubView("log");
    setSelectedBatchId(null);
    setBatchTraces([]);
    setBatchTracesError(null);
  }, []);

  const switchToAgentBatches = useCallback(() => {
    setActivitySubView("batches");
    const firstId = externalJobBatchIds[0];
    if (firstId != null) {
      void fetchBatchTraces(firstId);
    }
  }, [externalJobBatchIds, fetchBatchTraces]);

  // Wider than the app's usual max-w-7xl: the job header carries two
  // segmented controls side by side, and a fourth view tab takes them past
  // 1280px, where the row wraps and pushes the board down.
  return (
    <div className="mx-auto flex h-[calc(100vh-7rem)] min-h-0 w-full max-w-[90rem] flex-1 flex-col">
      <Modal
        open={prepSheetOpen}
        title="Interview Preparation Sheet"
        onClose={() => {
          if (prepSheetSaving) return;
          setPrepSheetOpen(false);
        }}
        contentClassName="max-w-3xl"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPrepSheetOpen(false)}
              disabled={prepSheetSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void savePrepSheet()}
              disabled={prepSheetLoading || prepSheetSaving}
            >
              {prepSheetSaving ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving…
                </span>
              ) : (
                "Save"
              )}
            </Button>
          </>
        }
      >
        {prepSheetError ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {prepSheetError}
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="space-y-1">
            <div className="kanban-prep-label">
              Prompt
            </div>
            {prepSheetLoading ? (
              <div className="kanban-prep-textarea">
                <div className="space-y-2 animate-pulse">
                  <div className="h-3 w-11/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-10/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-full rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-9/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-10/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-8/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-11/12 rounded bg-[var(--bg-4)]" />
                  <div className="h-3 w-9/12 rounded bg-[var(--bg-4)]" />
                </div>
              </div>
            ) : (
              <textarea
                className="kanban-prep-textarea"
                value={prepSheetPrompt}
                onChange={(e) => setPrepSheetPrompt(e.target.value)}
                disabled={prepSheetSaving}
              />
            )}
            <p className="kanban-prep-hint">
              What you write here is appended to the existing task prompt.
            </p>
          </div>
        </div>
      </Modal>

      <AddFeedbackModal
        open={addFeedbackOpen}
        jobId={selectedJobId}
        userId={user?.id ?? ""}
        onClose={() => setAddFeedbackOpen(false)}
        onSaved={(entry) => {
          setAddFeedbackOpen(false);
          // What the client asked for, read out of the text on save. Without it
          // there is nothing to draft from — /jd-draft rejects the entry — so
          // the recruiter stays here. Empty covers both a source that said
          // nothing about the role and a reader that failed, and the response
          // tells the two apart nowhere, so the wording claims neither.
          const wants = entry.job_note?.trim() || null;
          if (!wants) {
            pushToast({
              title: "Feedback logged",
              description:
                "Nothing could be read out of it for the brief, so there are no changes to suggest.",
            });
            void fetchFeedback(0);
            return;
          }
          // Straight to the proposals for this one entry, skipping the picker:
          // the feedback that was just added is the feedback to draft from.
          // Coming back remounts this page, which reloads the list.
          const state: BriefReviewState = {
            jobId: selectedJobId,
            jobTitle: selectedJobTitle,
            feedbackIds: [entry.id],
            sources: [
              {
                id: entry.id,
                title: feedbackLabel({
                  kind: entry.kind,
                  title: entry.title,
                  candidateName: null,
                }),
                // Not a rejection: its words are the whole call or mail, which
                // the title stands for and `wants` already summarises.
                said: "",
                wants,
              },
            ],
          };
          navigate("/candidates/brief-review", { state });
        }}
      />

      <JdImproveModal
        open={jdModalOpen}
        jobId={selectedJobId}
        jobTitle={selectedJobTitle}
        notes={jdSourceNotes}
        onClose={() => setJdModalOpen(false)}
      />

      <StageRecallReminderModal
        open={stageRecallOpen}
        onClose={() => setStageRecallOpen(false)}
        jobId={selectedJobId}
        jobTitle={selectedJobTitle}
        stageName="First Interview"
        stageCandidateCount={firstInterviewCount}
        userId={user?.id}
        userEmail={user?.email}
        onScheduled={() => {
          pushToast({
            title: "Reminder scheduled",
            description: "First Interview recall reminder was saved.",
          });
        }}
      />

      <div className="kanban-meta-bar">
        <div className="kanban-meta-bar__primary">
          <div className="kanban-meta-bar__start">
            <div className="kanban-job-select-row">
              <div className="kanban-job-select">
                <JobsDropdown
                  variant="toolbar"
                  value={selectedJobId}
                  onChange={(
                    jobId,
                    jobTitle,
                    client,
                    jobDescription,
                    companyLogoUrl,
                  ) => {
                    applySelectedJob(jobId, {
                      jobTitle,
                      client,
                      jobDescription: jobDescription ?? "",
                      companyLogoUrl: companyLogoUrl ?? "",
                    });
                  }}
                  placeholder="Select job"
                  selectedLabel={
                    selectedJobId && selectedJobTitle
                      ? selectedJobClient
                        ? `${selectedJobTitle} · ${selectedJobClient}`
                        : selectedJobTitle
                      : undefined
                  }
                />
              </div>
              {selectedJobId && canManageJobs ? (
                <button
                  type="button"
                  className="jobs-icon-btn jobs-icon-btn--edit kanban-job-edit-btn"
                  aria-label={`Edit job: ${selectedJobTitle || "selected job"}`}
                  title="Edit job"
                  disabled={editLoadingJobId === selectedJobId}
                  onClick={() => void handleEditJob()}
                >
                  {editLoadingJobId === selectedJobId ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <Pencil className="h-4 w-4 shrink-0" />
                  )}
                </button>
              ) : null}
            </div>
            {selectedJobId && canUsePrepSheet ? (
              <button
                type="button"
                title="Interview preparation sheet"
                className="kanban-toolbar-btn"
                onClick={openPrepSheet}
                disabled={prepSheetLoading || prepSheetSaving}
              >
                {prepSheetLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Prep sheet</span>
              </button>
            ) : null}
            {!selectedJobId && viewMode === "kanban" ? (
              <span className="kanban-meta-pill">No job selected</span>
            ) : null}
          </div>
          <div className="kanban-meta-bar__end">
          {viewMode === "kanban" && selectedJobId ? (
            <div
              className="segmented-control"
              role="tablist"
              aria-label="Pipeline filter"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pipelineFilter === "active"}
                data-active={pipelineFilter === "active"}
                className="segmented-control__item"
                onClick={() => setPipelineFilter("active")}
              >
                <span>In consideration</span>
                {showPipelineFilterCounts ? (
                  <span className="segmented-control__count">
                    {activeCandidates.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pipelineFilter === "rejected"}
                data-active={pipelineFilter === "rejected"}
                className="segmented-control__item"
                onClick={() => {
                  rejectedCacheReadyRef.current = false;
                  setPipelineFilter("rejected");
                  void fetchRejectedCandidates({ background: true });
                }}
              >
                <span>Rejected</span>
                {showPipelineFilterCounts ? (
                  <span className="segmented-control__count">
                    {rejectedCandidates.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pipelineFilter === "underrated"}
                data-active={pipelineFilter === "underrated"}
                className="segmented-control__item"
                onClick={() => {
                  underratedCacheReadyRef.current = false;
                  setPipelineFilter("underrated");
                  void fetchUnderratedCandidates({ background: true });
                }}
              >
                <span>Underrated</span>
                {showPipelineFilterCounts ? (
                  <span className="segmented-control__count">
                    {underratedCandidates.length}
                  </span>
                ) : null}
              </button>
            </div>
          ) : null}
          <div className="segmented-control" role="tablist" aria-label="Candidates view">
            {canViewJobFeedback ? (
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "overview"}
                data-active={viewMode === "overview"}
                className="segmented-control__item"
                onClick={() => {
                  setViewMode("overview");
                  setPipelineFilter("active");
                }}
              >
                <FileText className="segmented-control__item-icon" aria-hidden />
                <span>Overview</span>
              </button>
            ) : null}
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              data-active={viewMode === "kanban"}
              className="segmented-control__item"
              onClick={() => setViewMode("kanban")}
            >
              <LayoutGrid className="segmented-control__item-icon" aria-hidden />
              <span>Board</span>
              {selectedJobId && showPipelineFilterCounts ? (
                <span className="segmented-control__count">
                  {activeCandidates.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "activity"}
              data-active={viewMode === "activity"}
              className="segmented-control__item"
              onClick={() => {
                setViewMode("activity");
                setPipelineFilter("active");
                switchToActivityLog();
                void fetchActivity(
                  activityStartDate || undefined,
                  activityEndDate || undefined,
                  0,
                );
              }}
            >
              <Activity className="segmented-control__item-icon" aria-hidden />
              <span>Activity</span>
              {viewMode === "activity" || activityTotal > 0 ? (
                <span className="segmented-control__count">{activityTotal}</span>
              ) : null}
            </button>
            {canViewJobFeedback ? (
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "feedback"}
                data-active={viewMode === "feedback"}
                className="segmented-control__item"
                onClick={() => {
                  setViewMode("feedback");
                  setPipelineFilter("active");
                }}
              >
                <MessageSquare
                  className="segmented-control__item-icon"
                  aria-hidden
                />
                <span>Feedback</span>
                {viewMode === "feedback" || feedbackTotal > 0 ? (
                  <span className="segmented-control__count">
                    {feedbackTotal}
                  </span>
                ) : null}
              </button>
            ) : null}
            {canViewJobFeedback ? (
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "pool"}
                data-active={viewMode === "pool"}
                className="segmented-control__item"
                onClick={() => {
                  setViewMode("pool");
                  setPipelineFilter("active");
                }}
              >
                <Sparkles className="segmented-control__item-icon" aria-hidden />
                <span>Potential fits</span>
              </button>
            ) : null}
          </div>
          </div>
        </div>
        {viewMode === "activity" ? (
          <div className="kanban-meta-bar__filters">
            {externalJobBatchIds.length > 0 ? (
              <div
                className="segmented-control kanban-activity-subtabs kanban-activity-subtabs--compact"
                role="tablist"
                aria-label="Activity view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activitySubView === "log"}
                  data-active={activitySubView === "log"}
                  className="segmented-control__item"
                  onClick={switchToActivityLog}
                >
                  <Activity className="segmented-control__item-icon" aria-hidden />
                  <span>Log</span>
                  <span className="segmented-control__count">{activityTotal}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activitySubView === "batches"}
                  data-active={activitySubView === "batches"}
                  className="segmented-control__item"
                  onClick={switchToAgentBatches}
                >
                  <Bot className="segmented-control__item-icon" aria-hidden />
                  <span>Agent Batches</span>
                  <span className="segmented-control__count">
                    {externalJobBatchIds.length}
                  </span>
                </button>
              </div>
            ) : null}
            {activitySubView === "log" ? (
              <div className="kanban-activity-filters__dates">
                <button
                  type="button"
                  className={`kanban-filter-btn${activityDatePreset === "today" ? " kanban-filter-btn--active" : ""}`}
                  onClick={() => {
                    setActivityDateRangeError(null);
                    setActivityStartDate("");
                    setActivityEndDate("");
                    void fetchActivity(undefined, undefined, 0);
                  }}
                >
                  Today
                </button>
                <button
                  type="button"
                  className={`kanban-filter-btn${activityDatePreset === "month" ? " kanban-filter-btn--active" : ""}`}
                  onClick={() => {
                    const now = new Date();
                    const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
                    const end = toYmd(
                      new Date(now.getFullYear(), now.getMonth() + 1, 0),
                    );
                    setActivityDateRangeError(null);
                    setActivityStartDate(start);
                    setActivityEndDate(end);
                    void fetchActivity(start, end, 0);
                  }}
                >
                  This Month
                </button>
                <button
                  type="button"
                  className={`kanban-filter-btn${activityDatePreset === "year" ? " kanban-filter-btn--active" : ""}`}
                  onClick={() => {
                    const year = new Date().getFullYear();
                    const start = `${year}-01-01`;
                    const end = `${year}-12-31`;
                    setActivityDateRangeError(null);
                    setActivityStartDate(start);
                    setActivityEndDate(end);
                    void fetchActivity(start, end, 0);
                  }}
                >
                  This Year
                </button>
                <div className="kanban-activity-filters__field">
                  <label className="kanban-filter-label" htmlFor="activity-start-date">
                    Start
                  </label>
                  <input
                    id="activity-start-date"
                    type="date"
                    className={`kanban-filter-input${activityDateRangeMessage ? " kanban-filter-input--invalid" : ""}`}
                    value={activityStartDate}
                    max={activityEndDate || undefined}
                    aria-invalid={Boolean(activityDateRangeMessage) || undefined}
                    aria-describedby={
                      activityDateRangeMessage ? "activity-date-range-error" : undefined
                    }
                    onChange={(e) => {
                      const next = e.target.value;
                      if (isActivityDateRangeInverted(next, activityEndDate)) {
                        e.target.value = activityStartDate;
                        setActivityDateRangeError(
                          "Start date must be on or before the end date.",
                        );
                        return;
                      }
                      setActivityDateRangeError(null);
                      setActivityStartDate(next);
                    }}
                  />
                </div>
                <div className="kanban-activity-filters__field">
                  <label className="kanban-filter-label" htmlFor="activity-end-date">
                    End
                  </label>
                  <input
                    id="activity-end-date"
                    type="date"
                    className={`kanban-filter-input${activityDateRangeMessage ? " kanban-filter-input--invalid" : ""}`}
                    value={activityEndDate}
                    min={activityStartDate || undefined}
                    aria-invalid={Boolean(activityDateRangeMessage) || undefined}
                    aria-describedby={
                      activityDateRangeMessage ? "activity-date-range-error" : undefined
                    }
                    onChange={(e) => {
                      const next = e.target.value;
                      if (isActivityDateRangeInverted(activityStartDate, next)) {
                        e.target.value = activityEndDate;
                        setActivityDateRangeError(
                          "Start date must be on or before the end date.",
                        );
                        return;
                      }
                      setActivityDateRangeError(null);
                      setActivityEndDate(next);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="kanban-filter-btn kanban-filter-btn--primary"
                  disabled={activityDateRangeInvalid}
                  title={
                    activityDateRangeInvalid
                      ? "Start date must be on or before the end date."
                      : undefined
                  }
                  onClick={() => {
                    if (activityDateRangeInvalid) return;
                    setActivityDateRangeError(null);
                    void fetchActivity(
                      activityStartDate || undefined,
                      activityEndDate || undefined,
                      0,
                    );
                  }}
                >
                  Apply
                </button>
                {activityDateRangeMessage ? (
                  <p
                    id="activity-date-range-error"
                    className="kanban-activity-filters__error"
                    role="alert"
                  >
                    {activityDateRangeMessage}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {rescoreBanner ? (
        <div className="rescore-banner" role="status">
          <CheckCircle2 className="rescore-banner__icon" aria-hidden />
          <div className="rescore-banner__text">
            <p className="rescore-banner__title">{rescoreBanner.title}</p>
            <p className="rescore-banner__detail">{rescoreBanner.detail}</p>
          </div>
          {rescoreBanner.dismissable ? (
            <Button size="sm" variant="secondary" onClick={() => void dismissRescore()}>
              Dismiss
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 min-h-0 flex-1 overflow-x-auto pb-4">
        {viewMode === "overview" && canViewJobFeedback ? (
          !selectedJobId ? (
            <div className="kanban-state-panel">
              <p className="kanban-state-panel__title">Select a job</p>
              <div className="kanban-state-panel__hint">
                The brief and its feedback belong to a job.
              </div>
            </div>
          ) : (
            <div className="job-overview">
              <section className="job-overview__panel">
                <div className="job-overview__panel-head">
                  <h2 className="job-overview__panel-title">Job description</h2>
                </div>
                {selectedJobDescription ? (
                  <article
                    className="job-overview__jd"
                    dangerouslySetInnerHTML={{ __html: selectedJobDescription }}
                  />
                ) : jdLoadingForId === selectedJobId ? (
                  <p className="job-overview__empty">Loading the brief…</p>
                ) : (
                  <p className="job-overview__empty">
                    This job has no description yet.
                  </p>
                )}
              </section>

              <section className="job-overview__panel">
                <div className="job-overview__panel-head">
                  <h2 className="job-overview__panel-title">Feedback</h2>
                  <div className="job-overview__panel-actions">
                    {/* Same gate as the Feedback tab: offered only while
                        something unapplied can still shape the brief. */}
                    {jdSourceNotes.length > 0 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        title={`${jdSourceNotes.length} piece${
                          jdSourceNotes.length === 1 ? "" : "s"
                        } of feedback on this page can still shape the brief`}
                        onClick={() => setJdModalOpen(true)}
                      >
                        Improve JD
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
                      onClick={() => setAddFeedbackOpen(true)}
                    >
                      Add feedback
                    </Button>
                  </div>
                </div>
                {feedbackLoading && feedbackItems.length === 0 ? (
                  <p className="job-overview__empty">Loading feedback…</p>
                ) : feedbackItems.length === 0 ? (
                  <p className="job-overview__empty">
                    Nothing logged yet. Rejections land here automatically; add a
                    call or an email with the button above.
                  </p>
                ) : (
                  <ol className="job-overview__feed">
                    {feedbackItems.map((f) => (
                      <li key={f.id} className="job-overview__item">
                        <div className="job-overview__item-head">
                          <span className="job-overview__item-title">
                            {f.title || f.candidate_name || "Unknown"}
                          </span>
                          <span className="job-overview__kind">
                            {f.kind === "transcript"
                              ? "Call"
                              : f.kind === "note"
                                ? "Note"
                                : "Rejection"}
                          </span>
                          {f.applied_jd_version ? (
                            <span className="job-overview__applied">
                              in the brief since v{f.applied_jd_version}
                            </span>
                          ) : null}
                        </div>
                        {f.rejection_note ? (
                          <p className="job-overview__said">{f.rejection_note}</p>
                        ) : null}
                        {f.job_note ? (
                          <p className="job-overview__wants">{f.job_note}</p>
                        ) : null}
                        <div className="job-overview__item-meta">
                          {f.created_by_name || "—"}
                          {f.created_at
                            ? ` · ${new Date(f.created_at).toLocaleDateString()}`
                            : ""}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )
        ) : viewMode === "pool" && canViewJobFeedback ? (
          !selectedJobId ? (
            <div className="kanban-state-panel">
              <p className="kanban-state-panel__title">Select a job</p>
              <div className="kanban-state-panel__hint">
                Potential fits are found for a job.
              </div>
            </div>
          ) : (
            <PoolMatchesPanel
              jobId={selectedJobId}
              onCandidateAdded={() => refreshPipelineDataRef.current()}
              onOpenProfile={(candidateId, jobId) =>
                openCandidateProfilePage(String(candidateId), { jobId: String(jobId) })
              }
            />
          )
        ) : viewMode === "feedback" && canViewJobFeedback ? (
          !selectedJobId ? (
            <div className="kanban-state-panel">
              <p className="kanban-state-panel__title">Select a job</p>
              <div className="kanban-state-panel__hint">
                Feedback is recorded against a job.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {jdSourceNotes.length > 0 ? (
                <div className="flex items-center justify-end gap-3">
                  <span className="kanban-activity-pager__info">
                    {jdSourceNotes.length} piece
                    {jdSourceNotes.length === 1 ? "" : "s"} of feedback on this
                    page can still shape the brief.
                  </span>
                  <button
                    type="button"
                    className="kanban-filter-btn"
                    onClick={() => setJdModalOpen(true)}
                  >
                    Improve JD
                  </button>
                </div>
              ) : null}
              {feedbackError ? (
                <div className="kanban-state-panel">
                  <p className="kanban-state-panel__title">{feedbackError}</p>
                </div>
              ) : feedbackLoading && feedbackItems.length === 0 ? (
                <div className="kanban-state-panel">
                  <p className="kanban-state-panel__title">Loading feedback…</p>
                </div>
              ) : feedbackItems.length === 0 ? (
                <div className="kanban-state-panel kanban-state-panel--tall">
                  <div className="kanban-state-panel__title">
                    No feedback yet
                  </div>
                  <div className="kanban-state-panel__hint">
                    Feedback is captured when a candidate is rejected.
                  </div>
                </div>
              ) : (
                <div
                  className="table-card"
                  style={{
                    opacity: feedbackLoading ? 0.55 : 1,
                    transition: "opacity 120ms ease",
                  }}
                  aria-busy={feedbackLoading}
                >
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: "18%" }}>Candidate</th>
                        <th style={{ width: "32%" }}>What the client said</th>
                        <th style={{ width: "27%" }}>Notes about the role</th>
                        <th style={{ width: "12%" }}>Logged by</th>
                        <th style={{ width: "11%", textAlign: "right" }}>
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {feedbackItems.map((f) => (
                        <tr key={f.id}>
                          <td>
                            <div>
                              {f.kind === "rejection"
                                ? f.candidate_name || "Unknown candidate"
                                : f.title || "Untitled"}
                            </div>
                            <div className="cell-muted">
                              {/* A transcript has no candidate and no verdict,
                                  so say what it is instead. */}
                              {f.kind === "transcript"
                                ? "call"
                                : f.kind === "note"
                                  ? "note or email"
                                  : f.source === "candidate"
                                    ? "candidate withdrew"
                                    : "rejected by us"}
                              {/* Either note can be what shaped the brief, so
                                  this belongs to the row, not to one cell. */}
                              {f.applied_jd_version
                                ? ` · in the brief since v${f.applied_jd_version}`
                                : ""}
                            </div>
                          </td>
                          <td>
                            <div className="feedback-cell-clamp">
                              {f.rejection_note || "—"}
                            </div>
                          </td>
                          <td className="cell-muted">
                            <div className="feedback-cell-clamp">
                              {f.job_note || "—"}
                            </div>
                          </td>
                          <td className="cell-muted">
                            {f.created_by_name || "—"}
                          </td>
                          <td
                            className="cell-muted"
                            style={{ textAlign: "right" }}
                          >
                            {f.created_at
                              ? new Date(f.created_at).toLocaleDateString()
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="kanban-activity-pager">
                <div className="kanban-activity-pager__info">
                  Showing {feedbackItems.length === 0 ? 0 : feedbackOffset + 1}–
                  {Math.min(
                    feedbackOffset + feedbackItems.length,
                    feedbackTotal,
                  )}{" "}
                  of {feedbackTotal}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="kanban-filter-btn"
                    disabled={feedbackLoading || feedbackOffset <= 0}
                    onClick={() =>
                      void fetchFeedback(
                        Math.max(0, feedbackOffset - feedbackLimit),
                      )
                    }
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="kanban-filter-btn"
                    disabled={
                      feedbackLoading ||
                      feedbackOffset + feedbackItems.length >= feedbackTotal
                    }
                    onClick={() =>
                      void fetchFeedback(feedbackOffset + feedbackLimit)
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )
        ) : viewMode === "activity" ? (
          <div className="space-y-3">
            {activitySubView === "batches" && externalJobBatchIds.length > 0 ? (
              <div className="kanban-agent-view">
                <aside className="kanban-agent-view__sidebar">
                  <div className="kanban-agent-view__sidebar-label">Batches</div>
                  <ul className="kanban-agent-view__batch-list">
                    {externalJobBatchIds.map((batchId) => (
                      <li key={batchId}>
                        <button
                          type="button"
                          className={`kanban-agent-view__batch-btn${selectedBatchId === batchId ? " kanban-agent-view__batch-btn--active" : ""}`}
                          aria-pressed={selectedBatchId === batchId}
                          onClick={() => void fetchBatchTraces(batchId)}
                        >
                          <span className="kanban-agent-view__batch-id">
                            Batch {batchId}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </aside>
                <section className="kanban-agent-view__main">
                  <div className="kanban-agent-view__main-header">
                    <div className="kanban-agent-view__main-title">
                      {selectedBatchId != null
                        ? `Batch #${selectedBatchId}`
                        : "Agent traces"}
                    </div>
                    {!batchTracesLoading && batchTraces.length > 0 ? (
                      <div className="kanban-agent-view__main-meta">
                        {batchTraces.length} trace
                        {batchTraces.length === 1 ? "" : "s"}
                      </div>
                    ) : null}
                  </div>
                  <div className="kanban-activity-panel kanban-agent-view__panel">
                    {batchTracesLoading ? (
                      <div className="kanban-activity-panel__loading">
                        <Loader2
                          className="mr-2 inline h-4 w-4 animate-spin"
                          aria-hidden
                        />
                        Loading traces…
                      </div>
                    ) : batchTracesError ? (
                      <div className="kanban-activity-panel__empty kanban-agent-view__error">
                        {batchTracesError}
                      </div>
                    ) : batchTraces.length === 0 ? (
                      <div className="kanban-activity-panel__empty">
                        No traces found for this batch.
                      </div>
                    ) : (
                      <ul className="kanban-activity-list">
                        {batchTraces.map((trace) => (
                          <li key={trace.id} className="kanban-activity-list__item">
                            <div className="flex items-start justify-between gap-3">
                              <div className="kanban-activity-list__desc min-w-0">
                                {trace.traces}
                              </div>
                              <div className="kanban-activity-list__time">
                                #{trace.id}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <>
            <div className="kanban-activity-panel">
              {activityLoading ? (
                <div className="kanban-activity-panel__loading">Loading activity…</div>
              ) : activityError ? (
                <div className="p-6 text-sm text-rose-700">{activityError}</div>
              ) : activityItems.length === 0 ? (
                <div className="kanban-activity-panel__empty">No activity found for selected range.</div>
              ) : (
                <ul className="kanban-activity-list">
                  {activityItems.map((a) => (
                    <li key={a.id} className="kanban-activity-list__item">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="kanban-activity-list__title">
                            {a.title}
                          </div>
                          <div className="kanban-activity-list__desc">{a.description}</div>
                        </div>
                        <div className="kanban-activity-list__time">
                          {a.createdAt ? new Date(a.createdAt).toLocaleString() : "—"}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="kanban-activity-pager">
              <div className="kanban-activity-pager__info">
                Showing {activityItems.length === 0 ? 0 : activityOffset + 1}–
                {Math.min(activityOffset + activityItems.length, activityTotal)} of {activityTotal}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="kanban-filter-btn"
                  disabled={
                    activityLoading || activityDateRangeInvalid || activityOffset <= 0
                  }
                  onClick={() =>
                    void fetchActivity(
                      activityStartDate || undefined,
                      activityEndDate || undefined,
                      Math.max(0, activityOffset - activityLimit),
                    )
                  }
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="kanban-filter-btn"
                  disabled={
                    activityLoading ||
                    activityDateRangeInvalid ||
                    activityOffset + activityItems.length >= activityTotal
                  }
                  onClick={() =>
                    void fetchActivity(
                      activityStartDate || undefined,
                      activityEndDate || undefined,
                      activityOffset + activityLimit,
                    )
                  }
                >
                  Next
                </button>
              </div>
            </div>
              </>
            )}
          </div>
        ) : selectedJobId ? (
          pipelineFilter === "active" && candidatesLoading ? (
            <div className="kanban-state-panel">
              <p className="kanban-state-panel__title">
                Loading candidates…
              </p>
            </div>
          ) : pipelineFilter === "active" && candidates.length === 0 ? (
            <div className="kanban-state-panel kanban-state-panel--tall">
              <div className="kanban-state-panel__icon-wrap">
                <Plus className="h-5 w-5" />
              </div>
              <div className="kanban-state-panel__title">
                No candidates yet
              </div>
              <div className="kanban-state-panel__hint">
                Add candidates to start tracking them across stages.
              </div>
              {canAddCandidates ? (
                <Button
                  type="button"
                  onClick={openAddCandidateModal}
                  className="mt-2"
                >
                  <Plus className="h-4 w-4" />
                  Add candidates
                </Button>
              ) : null}
            </div>
          ) : pipelineFilter === "active" && activeCandidates.length === 0 ? (
            <div className="kanban-state-panel kanban-state-panel--tall">
              <div className="kanban-state-panel__icon-wrap">
                <Ban className="h-5 w-5" />
              </div>
              <div className="kanban-state-panel__title">
                No active candidates on the board
              </div>
              <div className="kanban-state-panel__hint">
                All candidates for this job may be rejected. Switch to Rejected
                to review them.
              </div>
              <Button
                type="button"
                variant="secondary"
                className="mt-2"
                onClick={() => setPipelineFilter("rejected")}
              >
                View rejected candidates
              </Button>
              {canAddCandidates ? (
                <Button
                  type="button"
                  onClick={openAddCandidateModal}
                  className="mt-2"
                >
                  <Plus className="h-4 w-4" />
                  Add candidates
                </Button>
              ) : null}
            </div>
          ) : hasCandidateSearch &&
            pipelineCandidatesUnfiltered.length > 0 &&
            pipelineCandidates.length === 0 ? (
            <div className="kanban-state-panel kanban-state-panel--tall">
              <div className="kanban-state-panel__icon-wrap">
                <Search className="h-5 w-5" />
              </div>
              <div className="kanban-state-panel__title">
                No candidates match your search
              </div>
              <div className="kanban-state-panel__hint">
                Try a different name, source, tag, or status.
              </div>
              <Button
                type="button"
                variant="secondary"
                className="mt-2"
                onClick={() => setCandidateSearch("")}
              >
                Clear search
              </Button>
            </div>
          ) : (
            <div
              className="kanban-board-surface relative flex h-full gap-4"
              style={{ minWidth: "max-content" }}
            >
              {pipelineStages.map((stage) => (
                <KanbanColumn
                  key={stage.id}
                  stage={stage}
                  candidates={pipelineByStage.get(stage.id) ?? []}
                  onDrop={onStageChange}
                  canUpdateCandidateStatus={canUpdateCandidateStatus}
                  showCandidateSourceTag={showCandidateSourceTag}
                  showStageMenu={
                    stage.id === "first" && pipelineFilter === "active"
                  }
                  onStageMenuClick={() => setStageRecallOpen(true)}
                  onCardClick={(candidateId) => {
                    openCandidateProfilePage(candidateId);
                  }}
                  onRescrape={handleRescrape}
                />
              ))}
              {pipelineFilter === "rejected" && rejectedLoading ? (
                <div
                  className="kanban-board-surface__loading"
                  aria-live="polite"
                  aria-busy="true"
                >
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                </div>
              ) : null}
              {pipelineFilter === "underrated" && underratedLoading ? (
                <div
                  className="kanban-board-surface__loading"
                  aria-live="polite"
                  aria-busy="true"
                >
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                </div>
              ) : null}
            </div>
          )
        ) : (
          <div className="kanban-empty-state">
            <p className="kanban-empty-state__title">
              Select a job to view candidates
            </p>
            <p className="kanban-empty-state__hint">
              Choose a job from the dropdown above to see the kanban board
            </p>
          </div>
        )}
      </div>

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
                    initialJobFull={jobModalEditPayload ?? undefined}
                    onRequestClose={closeJobModal}
                    onSaveAndClose={refreshSelectedJobMeta}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {addCandidateModalOpen
        ? createPortal(
            <div className="fixed inset-0 z-[10000]" role="presentation">
              <div
                className="kanban-modal-scrim absolute inset-0 backdrop-blur-[2px]"
                onClick={closeAddCandidateModal}
                aria-hidden
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
                <div
                  className="app-portal pointer-events-auto flex h-[min(90vh,calc(100dvh-3rem))] max-h-[min(90vh,calc(100dvh-3rem))] w-full max-w-[min(96vw,1320px)] flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <AddCandidatesPage
                    embedded
                    initialPrefill={addCandidatePrefill}
                    restorePending={addCandidateRestore}
                    onRequestClose={closeAddCandidateModal}
                    onCandidateSaved={() => {
                      refreshPipelineData();
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

    </div>
  );
}

function KanbanColumn({
  stage,
  candidates,
  onDrop,
  canUpdateCandidateStatus,
  showCandidateSourceTag = true,
  showStageMenu = false,
  onStageMenuClick,
  onCardClick,
  onRescrape,
}: {
  stage: BoardStage;
  candidates: Candidate[];
  onDrop: (candidateId: string, newStageId: StageId) => void;
  canUpdateCandidateStatus: boolean;
  showCandidateSourceTag?: boolean;
  showStageMenu?: boolean;
  onStageMenuClick?: () => void;
  onCardClick: (candidateId: string) => void;
  onRescrape: (candidateId: number) => void;
}) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!canUpdateCandidateStatus) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setIsDragOver(true);
  }, [canUpdateCandidateStatus]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!canUpdateCandidateStatus) return;
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node))
      setIsDragOver(false);
  }, [canUpdateCandidateStatus]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!canUpdateCandidateStatus) return;
      e.preventDefault();
      setIsDragOver(false);
      const candidateId = e.dataTransfer.getData("application/x-candidate-id");
      if (candidateId) onDrop(candidateId, stage.id);
    },
    [canUpdateCandidateStatus, stage.id, onDrop],
  );

  const dotColor =
    stage.color === "amber"
      ? "bg-amber-500"
      : stage.color === "emerald"
        ? "bg-emerald-500"
        : stage.color === "sky"
          ? "bg-sky-500"
          : "bg-slate-400";

  return (
    <div
      className={cn("kanban-column", isDragOver && "kanban-column--drag-over")}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="kanban-column__header">
        <div className="flex items-center gap-2">
          {stage.color !== "slate" && (
            <span className={cn("h-2 w-2 rounded-full", dotColor)} />
          )}
          <span className="kanban-column__title">
            {stage.name}
          </span>
          <span className="kanban-column__count">
            {candidates.length}
          </span>
        </div>
        {showStageMenu ? (
          <button
            type="button"
            className="kanban-column__menu-btn"
            aria-label={`${stage.name} reminder options`}
            onClick={() => onStageMenuClick?.()}
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div className="kanban-column__body">
        {candidates.map((c) => (
          <CandidateCard
            key={c.id}
            candidate={c}
            stageId={stage.id}
            canUpdateCandidateStatus={canUpdateCandidateStatus}
            showCandidateSourceTag={showCandidateSourceTag}
            onCardClick={onCardClick}
            onRescrape={onRescrape}
          />
        ))}
      </div>
    </div>
  );
}

function CandidateCard({
  candidate,
  canUpdateCandidateStatus,
  showCandidateSourceTag = true,
  onCardClick,
  onRescrape,
}: {
  candidate: Candidate;
  stageId: StageId;
  canUpdateCandidateStatus: boolean;
  showCandidateSourceTag?: boolean;
  onCardClick: (id: string) => void;
  onRescrape: (candidateId: number) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const justDragged = useRef(false);
  // A card still being scraped, or whose scrape failed, stays in its stage until it is filled in.
  const canDrag = canUpdateCandidateStatus && !candidate.scrapeStatus;
  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      if (!canDrag) return;
      e.dataTransfer.setData("application/x-candidate-id", candidate.id);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", candidate.id);
      setIsDragging(true);
    },
    [canDrag, candidate.id],
  );

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 100);
  }, []);

  const handleClick = useCallback(() => {
    if (!justDragged.current) onCardClick(candidate.id);
  }, [candidate.id, onCardClick]);

  return (
    <div
      draggable={canDrag}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={handleClick}
      className={cn(
        "kanban-candidate-card",
        canDrag
          ? "kanban-candidate-card--interactive"
          : "kanban-candidate-card--pointer",
        isDragging && "kanban-candidate-card--dragging",
      )}
    >
      <div className="flex items-start gap-3">
        <CandidateAvatarImg
          src={candidate.avatarUrl}
          alt={candidate.name}
          className="h-9 w-9 shrink-0 rounded-full object-cover"
          fallback={
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ backgroundColor: `hsl(${candidate.hue}, 65%, 45%)` }}
            >
              {candidate.initials}
            </div>
          }
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="kanban-candidate-card__name">
              {candidate.name}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {showCandidateSourceTag ? (
                <span
                  className={cn(
                    "kanban-source-tag",
                    sourceTagModifier(candidate.source),
                  )}
                >
                  {candidate.source}
                </span>
              ) : null}
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1">
            <RatingStarsDisplay
              value={candidate.rating}
              colorVariant={candidate.ratingColor}
              sizeClass="h-3.5 w-3.5"
              emptyClassName="kanban-star-empty"
            />
          </div>
          <div className="mt-1.5">
            <span
              className={cn(
                "candidate-application-status-pill kanban-application-status-pill",
                applicationStatusPillModifier(candidate.applicationStatus),
              )}
            >
              {formatApplicationStatusLabel(candidate.applicationStatus)}
            </span>
          </div>
          {candidate.scrapeStatus === "pending" ? (
            <div className="kanban-scrape-status">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              <span>Scraping profile…</span>
            </div>
          ) : null}
          {candidate.scrapeStatus === "failed" ? (
            <div
              className="kanban-scrape-status kanban-scrape-status--failed"
              title={candidate.scrapeError ?? undefined}
            >
              <span>Scraping failed</span>
              {candidate.candidateId != null ? (
                <button
                  type="button"
                  className="kanban-scrape-retry"
                  onClick={(e) => {
                    // The card itself opens the profile on click.
                    e.stopPropagation();
                    onRescrape(candidate.candidateId as number);
                  }}
                >
                  <RotateCw className="h-3 w-3" aria-hidden />
                  Rescrape
                </button>
              ) : null}
            </div>
          ) : null}
          {candidate.statusUpdating ? (
            <div className="mt-1">
              <div className="h-3 w-3 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
            </div>
          ) : null}
          {candidate.netTags.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {candidate.netTags.slice(0, 4).map((tag) => (
                <span key={tag} className="kanban-net-tag" title={tag}>
                  <Tag className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{tag}</span>
                </span>
              ))}
              {candidate.netTags.length > 4 ? (
                <span className="kanban-more-tags">
                  +{candidate.netTags.length - 4}
                </span>
              ) : null}
            </div>
          ) : null}
          {candidate.activityHint ? (
            <div className="kanban-activity-hint">
              <MessageSquare className="h-3 w-3" />
              <span className="line-clamp-2">{candidate.activityHint}</span>
            </div>
          ) : null}
          <div className="kanban-card-meta">
            <span>{candidate.time}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
