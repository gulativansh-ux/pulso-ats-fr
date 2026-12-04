import type { ExtractedCandidateData } from "../components/CandidateProfilePanel";
import type { TabId } from "../components/CandidateProfilePanel";
import type { CandidateCommentEntry } from "./candidateComments";
import { normalizeApplicationStatus } from "./applicationStatus";
import {
  normalizeCandidateLanguageFromApi,
  type CandidateLanguageApiItem,
} from "./candidateLanguage";
import { normalizePipelineStageId } from "./pipelineStage";
import { normalizeQuestionReviews } from "./transcriptionQuestionReviews";

export type CandidateDetailResponse = {
  candidate_id?: number;
  job_id?: number;
  company_id?: number;
  job_title?: string;
  name?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  profile_image_url?: string;
  linkedin_profile_image_url?: string;
  github?: string | null;
  instagram?: string | null;
  x?: string | null;
  address?: string;
  seniority?: string;
  salary_expectation?: string | number | null;
  language?: CandidateLanguageApiItem[];
  candidate_tags?: string[];
  candidate_source?: string | null;
  resume_url?: string;
  candidate_status?: string;
  application_status?: string | null;
  rejection_reason?: string | null;
  rejection_note?: string | null;
  rejected_at?: string | null;
  rating?: string;
  rating_color?: string | null;
  created_at?: string;
  summary?: string;
  evaluation?: string;
  interview_questions?: unknown;
  transcript?: string;
  transcript_rating?: number;
  transcript_review?: string;
  transcript_question_reviews?: unknown;
  question_reviews?: unknown;
  videos?: Array<{
    id?: number;
    candidate_id?: number;
    user_uuid?: string;
    bucket_name?: string;
    object_path?: string;
    filename: string;
    mime_type?: string;
    size_bytes?: number;
    view_url: string;
    created_at?: string;
  }>;
  /** Admin/recruiter only; omitted for company / company_member. */
  public_share_url?: string | null;
  public_share_active?: boolean;
  candidates_comments?: Array<{
    comment?: string;
    user_uuid?: string;
    created_at?: string;
    comment_type?: string;
    commenter_name?: string;
  }> | null;
  comments?: CandidateCommentEntry[] | null;
  cookies_value?: string | null;
  user_agent?: string | null;
  batch_id?: number | null;
  linkedin_data?: {
    run_id?: number;
    external_job_batch_id?: number | null;
    status?: string | null;
    created_at?: string | null;
    cookies_value?: string | null;
    user_agent?: string | null;
  } | null;
  bill_rate?: number | null;
};

function resolveLinkedInOutreachFields(res: CandidateDetailResponse): {
  cookiesValue?: string;
  userAgent?: string;
  batchId?: number;
} {
  const linkedinData = res.linkedin_data;
  const cookiesValue =
    linkedinData?.cookies_value?.trim() ||
    res.cookies_value?.trim() ||
    undefined;
  const userAgent =
    linkedinData?.user_agent?.trim() ||
    res.user_agent?.trim() ||
    undefined;
  const batchRaw =
    linkedinData?.external_job_batch_id ?? res.batch_id ?? undefined;
  const batchId =
    typeof batchRaw === "number" && Number.isFinite(batchRaw) ? batchRaw : undefined;
  return { cookiesValue, userAgent, batchId };
}

export type RatingColorVariant = "light" | "dark";

function parseRatingNum(s: string | undefined): number {
  if (!s) return 0;
  const m = String(s).match(/(\d+(?:\.\d+)?)/);
  return m ? Math.min(5, Math.max(0, parseFloat(m[1]))) : 0;
}

export function normalizeRatingColor(
  raw: string | null | undefined,
): RatingColorVariant | undefined {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "light") return "light";
  if (value === "dark") return "dark";
  return undefined;
}

export function formatCandidateSourceLabel(
  source: string | null | undefined,
): string | undefined {
  const raw = (source ?? "").trim();
  if (!raw) return undefined;
  return raw
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatSourcedDate(iso: string | undefined): string | null {
  if (!iso?.trim()) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

export function toExtractedCandidateData(
  res: CandidateDetailResponse,
): ExtractedCandidateData {
  const summaryRaw = res.summary ?? "";
  const summary = summaryRaw
    ? summaryRaw
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  return {
    candidateId: res.candidate_id,
    jobId: res.job_id,
    companyId: res.company_id,
    name: res.name ?? "",
    email: res.email ?? "",
    phone: res.phone ?? "",
    linkedIn: res.linkedin ?? "",
    address: res.address ?? "Empty",
    tags: res.candidate_tags ?? [],
    seniority: res.seniority,
    salaryExpectation:
      res.salary_expectation != null
        ? String(res.salary_expectation)
        : undefined,
    summary: summary.length > 0 ? summary : summaryRaw ? [summaryRaw] : [],
    summaryHtml: summaryRaw || undefined,
    evaluationText: res.evaluation,
    interviewQuestionsByLevel: res.interview_questions,
    resumeUrl: res.resume_url,
    language: normalizeCandidateLanguageFromApi(res.language),
    transcript: res.transcript,
    transcriptReviewHtml: res.transcript_review,
    transcriptReviewRating: res.transcript_rating,
    transcriptQuestionReviews: normalizeQuestionReviews(
      res.transcript_question_reviews ?? res.question_reviews,
    ),
    videos: res.videos,
    ratingDisplay: parseRatingNum(res.rating),
    ratingColor: normalizeRatingColor(res.rating_color),
    github: res.github ?? undefined,
    stage: normalizePipelineStageId(res.candidate_status),
    applicationStatus: normalizeApplicationStatus(res.application_status),
    rejectionReason: res.rejection_reason?.trim() || undefined,
    rejectionNote: res.rejection_note?.trim() || undefined,
    rejectedAt: res.rejected_at?.trim() || undefined,
    jobTitle: res.job_title,
    createdAt: res.created_at,
    source: formatCandidateSourceLabel(res.candidate_source),
    ...resolveLinkedInOutreachFields(res),
    billRate: res.bill_rate ?? undefined,
  };
}

export type CandidateDetailsSearchParams = {
  jobId?: string;
  tab?: TabId;
  requestType?: "interview_request" | "send_offer" | "offer";
  scheduledInterviewAt?: string;
  source?: string;
  stageTime?: string;
};

export type CandidateDetailsKanbanJob = {
  job_id: string;
  job_title: string;
  client: string;
  job_description?: string;
  company_logo_url?: string;
};

export type CandidateDetailsReturnTo = {
  pathname: string;
  kanbanJob?: CandidateDetailsKanbanJob;
  /** Query string to restore on return (the Candidates page's search, filters and page). */
  search?: string;
  showRejectedCandidates?: boolean;
  showUnderratedCandidates?: boolean;
};

const KANBAN_RETURN_STORAGE_KEY = "ats.kanban.candidateReturnTo";

export function persistKanbanCandidateReturnTo(
  returnTo: CandidateDetailsReturnTo | null | undefined,
): void {
  if (typeof window === "undefined") return;
  try {
    if (!returnTo?.pathname?.trim() || !returnTo.kanbanJob?.job_id?.trim()) {
      window.sessionStorage.removeItem(KANBAN_RETURN_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      KANBAN_RETURN_STORAGE_KEY,
      JSON.stringify(returnTo),
    );
  } catch {
    // ignore quota / private mode
  }
}

export function consumeKanbanCandidateReturnTo(): CandidateDetailsReturnTo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KANBAN_RETURN_STORAGE_KEY);
    window.sessionStorage.removeItem(KANBAN_RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CandidateDetailsReturnTo;
    if (
      typeof parsed?.pathname !== "string" ||
      !parsed.pathname.trim() ||
      !parsed.kanbanJob?.job_id?.trim()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type CandidateDetailsLocationState = {
  candidateReturnTo?: CandidateDetailsReturnTo;
};

export function isCandidateDetailsLocationState(
  state: unknown,
): state is CandidateDetailsLocationState {
  if (typeof state !== "object" || state == null) return false;
  const returnTo = (state as CandidateDetailsLocationState).candidateReturnTo;
  return (
    typeof returnTo === "object" &&
    returnTo != null &&
    typeof returnTo.pathname === "string" &&
    returnTo.pathname.trim().length > 0
  );
}

export function buildKanbanReturnJobState(args: {
  jobId: string;
  jobTitle: string;
  jobClient: string;
  jobDescription?: string;
  companyLogoUrl?: string;
}): CandidateDetailsKanbanJob | undefined {
  const jobId = args.jobId.trim();
  if (!jobId) return undefined;
  return {
    job_id: jobId,
    job_title: args.jobTitle,
    client: args.jobClient,
    job_description: args.jobDescription?.trim() || undefined,
    company_logo_url: args.companyLogoUrl?.trim() || undefined,
  };
}

export function buildCandidateDetailsPath(
  candidateId: number | string,
  params?: CandidateDetailsSearchParams,
): string {
  const sp = new URLSearchParams();
  if (params?.jobId) sp.set("jobId", params.jobId);
  if (params?.tab) sp.set("tab", params.tab);
  if (params?.requestType) sp.set("requestType", params.requestType);
  if (params?.scheduledInterviewAt) {
    sp.set("scheduledInterviewAt", params.scheduledInterviewAt);
  }
  if (params?.source) sp.set("source", params.source);
  if (params?.stageTime) sp.set("stageTime", params.stageTime);
  const q = sp.toString();
  return `/candidates/${candidateId}${q ? `?${q}` : ""}`;
}

export function parseCandidateDetailsSearch(
  search: string,
): CandidateDetailsSearchParams {
  const sp = new URLSearchParams(search);
  const tabRaw = sp.get("tab");
  const validTabs: TabId[] = [
    "evaluation",
    "interview-questions",
    "messages",
    "comments",
    "resume",
    "interview-request",
    "review-outcome",
  ];
  const tab = validTabs.includes(tabRaw as TabId)
    ? (tabRaw as TabId)
    : undefined;
  const requestTypeRaw = sp.get("requestType");
  const requestType =
    requestTypeRaw === "interview_request" ||
    requestTypeRaw === "send_offer" ||
    requestTypeRaw === "offer"
      ? requestTypeRaw
      : undefined;
  return {
    jobId: sp.get("jobId") ?? undefined,
    tab,
    requestType,
    scheduledInterviewAt: sp.get("scheduledInterviewAt") ?? undefined,
    source: sp.get("source") ?? undefined,
    stageTime: sp.get("stageTime") ?? undefined,
  };
}
