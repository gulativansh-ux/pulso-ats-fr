/** Canonical pipeline stage ids used by candidate details + kanban. */
export const PIPELINE_STAGE_IDS = [
  "inbox",
  "first",
  "internal_review",
  "client_review",
  "client_interview",
  "reviewing",
  "offered",
  "hired",
] as const;

export type PipelineStageId = (typeof PIPELINE_STAGE_IDS)[number];

/**
 * Every spelling the status API and other candidate APIs may return.
 * Title case, lowercase, spaces, underscores, hyphens, and `extra_` prefixes
 * all collapse to one pipeline id.
 */
const STAGE_ALIASES: Record<string, PipelineStageId> = {
  inbox: "inbox",
  first: "first",
  first_interview: "first",
  extra_first_interview: "first",
  interview: "first",
  internal_review: "internal_review",
  extra_internal_review: "internal_review",
  client_review: "client_review",
  extra_client_review: "client_review",
  client_interview: "client_interview",
  extra_client_interview: "client_interview",
  reviewing: "reviewing",
  extra_reviewing: "reviewing",
  offered: "offered",
  offer: "offered",
  extra_offered: "offered",
  hired: "hired",
  extra_hired: "hired",
};

/** Values written to status and candidate APIs. */
const API_STATUS_BY_ID: Record<PipelineStageId, string> = {
  inbox: "inbox",
  first: "First Interview",
  internal_review: "Internal Review",
  client_review: "Client Review",
  client_interview: "Client Interview",
  reviewing: "Reviewing",
  offered: "Offered",
  hired: "Hired",
};

function statusToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function aliasForToken(token: string): PipelineStageId | undefined {
  if (STAGE_ALIASES[token]) return STAGE_ALIASES[token];
  if (token.startsWith("extra_")) {
    const withoutPrefix = token.slice("extra_".length);
    if (STAGE_ALIASES[withoutPrefix]) return STAGE_ALIASES[withoutPrefix];
  }
  return undefined;
}

/**
 * Map API `candidate_status` values (e.g. "Hired", "first-interview",
 * "extra_client_review") to pipeline select ids (e.g. "hired", "first").
 */
export function normalizePipelineStageId(
  raw: string | null | undefined,
): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "inbox";

  const token = statusToken(trimmed);
  const aliased = aliasForToken(token);
  if (aliased) return aliased;

  if ((PIPELINE_STAGE_IDS as readonly string[]).includes(token)) {
    return token;
  }

  return token;
}

/** Status string to send on `/status` and other candidate write APIs. */
export function toPipelineStageApiStatus(
  raw: string | null | undefined,
): string {
  const id = normalizePipelineStageId(raw);
  if ((PIPELINE_STAGE_IDS as readonly string[]).includes(id)) {
    return API_STATUS_BY_ID[id as PipelineStageId];
  }
  return (raw ?? "").trim() || "inbox";
}

export function formatPipelineStageLabel(
  raw: string | null | undefined,
): string {
  const id = normalizePipelineStageId(raw);
  switch (id) {
    case "inbox":
      return "Inbox";
    case "first":
      return "First Interview";
    case "internal_review":
      return "Internal Review";
    case "client_review":
      return "Client Review";
    case "client_interview":
      return "Client Interview";
    case "reviewing":
      return "Reviewing";
    case "offered":
      return "Offered";
    case "hired":
      return "Hired";
    default:
      return id
        .split(/[\s_]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ");
  }
}

export function isKnownPipelineStageId(raw: string | null | undefined): boolean {
  const id = normalizePipelineStageId(raw);
  return (PIPELINE_STAGE_IDS as readonly string[]).includes(id);
}
