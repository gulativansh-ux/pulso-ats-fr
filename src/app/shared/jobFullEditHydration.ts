import {
  Award,
  ClipboardCheck,
  FileCheck,
  Inbox,
  List,
  MessageSquare,
  StickyNote,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { getCountryNameFromIso } from "../data/countryCurrency";
import {
  allStateCodesForCountry,
  deriveCountryNamesFromStateCodes,
  resolveLocationDataCountryKey,
  stateCodesFromCountryNames,
} from "../components/LocationSelector";
import { parseLocationIdsList } from "../jobRequests/parseJobRequestLocation";
import type { JobFullApiJob, JobFullApiStage } from "./jobDescriptionPrefill";
import { normalizePipelineStageId } from "./pipelineStage";
import { recruiterIdsFromJob } from "./jobRecruiters";

const STAGE_ICONS: Array<{ match: (name: string) => boolean; icon: LucideIcon }> =
  [
    { match: (n) => n.toLowerCase() === "inbox", icon: Inbox },
    {
      match: (n) =>
        n.toLowerCase().includes("interview") && n.toLowerCase().includes("first"),
      icon: MessageSquare,
    },
    {
      match: (n) =>
        n.toLowerCase().includes("client") && n.toLowerCase().includes("review"),
      icon: FileCheck,
    },
    {
      match: (n) =>
        n.toLowerCase().includes("client") && n.toLowerCase().includes("interview"),
      icon: Users,
    },
    { match: (n) => n.toLowerCase().includes("reviewing"), icon: StickyNote },
    { match: (n) => n.toLowerCase().includes("offered"), icon: Award },
    { match: (n) => n.toLowerCase() === "hired", icon: UserCheck },
  ];

export function pickStageIcon(stageName: string): LucideIcon {
  switch (normalizePipelineStageId(stageName)) {
    case "inbox":
      return Inbox;
    case "first":
      return MessageSquare;
    case "internal_review":
      return ClipboardCheck;
    case "client_review":
      return FileCheck;
    case "client_interview":
      return Users;
    case "reviewing":
      return StickyNote;
    case "offered":
      return Award;
    case "hired":
      return UserCheck;
    default:
      break;
  }
  const n = stageName.trim();
  for (const { match, icon } of STAGE_ICONS) {
    if (match(n)) return icon;
  }
  return List;
}

export type StageItemHydration = {
  id: string;
  name: string;
  icon: LucideIcon;
};

export type TriggerInfoHydration = {
  trigger_name: string;
  json_data: Record<string, unknown>;
};

const DEPT_OPTIONS = new Set([
  "engineering",
  "product",
  "design",
  "marketing",
  "sales",
  "hr",
  "finance",
  "operations",
  "custom",
]);

export type DraftHydrationFromJob = {
  job_status: "active" | "draft" | "closed";
  job_ad_title: string;
  job_description: string;
  selected_location_codes: number[];
  remote_status: string;
  openings: string;
  salary_country: string;
  salary_min: string;
  salary_max: string;
  department: string;
  department_custom: string;
  job_tags: string;
  audience_type: string;
  priority: string;
  seniority_level: string;
  recruiter_ids: string[];
  additional_users: string[];
  client_company_id: string;
  notes: string;
  sourcing_candidates: string;
};

export function buildDraftFromJobFullJob(job: JobFullApiJob): DraftHydrationFromJob {
  const locationCountry =
    typeof job.location_country === "string" ? job.location_country.trim() : "";
  const salaryCountry =
    typeof job.salary_country === "string" ? job.salary_country.trim() : "";

  let selected_location_codes: number[] = [];
  const fromLocationIdsList = parseLocationIdsList(job.location_ids_list);
  if (fromLocationIdsList?.length) {
    selected_location_codes = fromLocationIdsList;
  } else if (Array.isArray(job.selected_location) && job.selected_location.length) {
    selected_location_codes = job.selected_location
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n));
  } else if (
    Array.isArray(job.location_countries) &&
    job.location_countries.length
  ) {
    selected_location_codes = stateCodesFromCountryNames(
      job.location_countries.map((s) => String(s)),
    );
  } else if (locationCountry !== "") {
    const name = getCountryNameFromIso(locationCountry);
    const key = name ? resolveLocationDataCountryKey(name) : null;
    if (key) selected_location_codes = allStateCodesForCountry(key);
  }

  const inferredLocCountry =
    deriveCountryNamesFromStateCodes(selected_location_codes)[0] ?? "";
  const salC =
    salaryCountry !== ""
      ? getCountryNameFromIso(salaryCountry)
      : inferredLocCountry;

  const deptRaw = (job.department ?? "").trim();
  const rawDept = deptRaw.toLowerCase();
  const department = DEPT_OPTIONS.has(rawDept) ? rawDept : rawDept ? "custom" : "";
  const department_custom =
    department === "custom" && deptRaw ? deptRaw : "";

  const audience = (job.audience_type ?? "internal").trim().toLowerCase();
  const audience_type =
    audience === "internal" || audience === "external" || audience === "both"
      ? audience
      : "internal";

  const pr = (job.priority ?? "none").trim().toLowerCase();
  const priority =
    pr === "low" || pr === "medium" || pr === "high" ? pr : "none";

  const sen = (job.seniority_level ?? "none").trim().toLowerCase();
  const seniority_level =
    sen === "junior" || sen === "mid" || sen === "senior" ? sen : "none";

  const tags = Array.isArray(job.tags) ? job.tags.map((t) => String(t).trim()).filter(Boolean) : [];

  const addl = Array.isArray(job.additional_users)
    ? job.additional_users.map((u) => String(u).trim()).filter(Boolean)
    : [];

  const recruiter_ids = recruiterIdsFromJob(job);

  const agentCandidates =
    job.agent_candidates_count != null
      ? Number(job.agent_candidates_count)
      : NaN;
  const sourcing_candidates =
    Number.isFinite(agentCandidates) && agentCandidates >= 1
      ? String(Math.trunc(agentCandidates))
      : "20";

  return {
    job_status: normalizeJobStatus(job.job_status),
    job_ad_title: job.job_ad_title?.trim() ?? "",
    job_description: job.job_description ?? "",
    selected_location_codes,
    remote_status: normalizeRemote(job.remote_status),
    openings:
      job.openings != null && job.openings >= 0 ? String(job.openings) : "",
    salary_country: salC,
    salary_min:
      job.salary_min != null ? String(minMantissa(job.salary_min)) : "",
    salary_max:
      job.salary_max != null ? String(minMantissa(job.salary_max)) : "",
    department,
    department_custom,
    job_tags: tags.join(", "),
    audience_type,
    priority,
    seniority_level,
    recruiter_ids,
    additional_users: addl,
    client_company_id:
      job.company_id != null ? String(job.company_id) : "",
    notes: job.notes?.trim() ?? "",
    sourcing_candidates,
  };
}

function normalizeJobStatus(
  v: string | null | undefined,
): "active" | "draft" | "closed" {
  const status = (v ?? "active").trim().toLowerCase();
  if (status === "active") return "active";
  if (status === "draft") return "draft";
  if (status === "close") return "closed";
  return "active";
}

function normalizeRemote(v: string | null | undefined): string {
  const r = (v ?? "no_remote").trim().toLowerCase();
  if (r === "hybrid" || r === "remote" || r === "no_remote") return r;
  return "no_remote";
}

/** Avoid 10000.000000000001 style noise from JSON floats */
function minMantissa(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildStagesHydrationFromApi(stages: JobFullApiStage[]): {
  stages: StageItemHydration[];
  stageTriggers: Record<string, TriggerInfoHydration[]>;
  stageVisibility: Record<string, boolean>;
} {
  const sorted = [...stages].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const outStages: StageItemHydration[] = [];
  const stageTriggers: Record<string, TriggerInfoHydration[]> = {};
  const stageVisibility: Record<string, boolean> = {};

  for (const s of sorted) {
    const id = String(s.stage_id);
    const name = s.stage_name?.trim() || `Stage ${id}`;
    outStages.push({ id, name, icon: pickStageIcon(name) });
    stageVisibility[id] = s.visible_to_company ?? true;
    const triggers = Array.isArray(s.triggers) ? s.triggers : [];
    stageTriggers[id] = triggers.map((t) => ({
      trigger_name: t.trigger_name,
      json_data:
        t.json_data != null && typeof t.json_data === "object"
          ? (t.json_data as Record<string, unknown>)
          : {},
    }));
  }

  return { stages: outStages, stageTriggers, stageVisibility };
}
