/**
 * Derives display state from `comments[]` on each candidate (job candidates API).
 * Tag adds/removes are applied in chronological order; net tags survive add/remove pairs.
 */

export type CandidateCommentPayload = {
  text?: string;
  tag?: string;
  json_data?: Record<string, unknown>;
  comment_text_column?: string | null;
};

export type CandidateCommentEntry = {
  payload?: CandidateCommentPayload;
  created_at: string;
  trigger_id?: number;
  trigger_name?: string;
};

const TAG_ADD_TRIGGERS = new Set([
  "tag_candidate",
  "add_tag",
  "add_tags",
  "tag_add",
]);

const TAG_REMOVE_TRIGGERS = new Set([
  "remove_tag",
  "remove_tags",
  "tag_remove",
]);

function normKey(s: string): string {
  return s.trim().toLowerCase();
}

/** Split "a, b; c" style lists into individual tags. */
export function splitTagList(raw: string): string[] {
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractTagStrings(payload: CandidateCommentPayload | undefined): string[] {
  if (!payload) return [];
  const fromTop =
    typeof payload.tag === "string" && payload.tag.trim()
      ? payload.tag
      : typeof payload.json_data?.tag === "string" && String(payload.json_data.tag).trim()
        ? String(payload.json_data.tag)
        : "";
  if (!fromTop) return [];
  return splitTagList(fromTop);
}

export function extractCommentText(
  payload: CandidateCommentPayload | undefined,
): string {
  if (!payload) return "";
  const t =
    (typeof payload.text === "string" && payload.text.trim() && payload.text) ||
    (typeof payload.json_data?.comment === "string" &&
    String(payload.json_data.comment).trim()
      ? String(payload.json_data.comment)
      : "") ||
    (typeof payload.comment_text_column === "string" && payload.comment_text_column.trim()
      ? payload.comment_text_column
      : "");
  return t.trim();
}

/**
 * Apply tag add/remove events in time order; returns final tag labels (stable sort).
 * Matching remove uses case-insensitive key; display keeps first-seen casing.
 */
export function netTagsFromComments(
  comments: CandidateCommentEntry[] | undefined | null,
): string[] {
  if (!comments?.length) return [];
  const sorted = [...comments].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const active = new Map<string, string>();

  for (const c of sorted) {
    const name = (c.trigger_name ?? "").toLowerCase().trim();
    if (TAG_ADD_TRIGGERS.has(name)) {
      for (const raw of extractTagStrings(c.payload)) {
        const key = normKey(raw);
        if (key) active.set(key, raw.trim());
      }
    } else if (TAG_REMOVE_TRIGGERS.has(name)) {
      for (const raw of extractTagStrings(c.payload)) {
        const key = normKey(raw);
        if (key) active.delete(key);
      }
    }
  }

  return [...active.values()].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

const TAG_TRIGGER_SKIP_HINT = new Set([
  ...TAG_ADD_TRIGGERS,
  ...TAG_REMOVE_TRIGGERS,
]);

const TRIGGER_HINT: Record<string, string> = {
  send_message: "Message sent",
  share_candidate: "Candidate shared",
  add_comment: "", // use body text
};

/** One short line for the card: latest meaningful non-tag activity (comment text or fixed labels). */
export function activityHintFromComments(
  comments: CandidateCommentEntry[] | undefined | null,
): string | null {
  if (!comments?.length) return null;
  const sorted = [...comments].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  for (const c of sorted) {
    const name = (c.trigger_name ?? "").toLowerCase().trim();
    if (!name || TAG_TRIGGER_SKIP_HINT.has(name)) continue;

    // Requirement: don't show add_comment content on kanban cards.
    if (name === "add_comment") continue;

    if (name.endsWith("_comment")) {
      const text = extractCommentText(c.payload);
      if (text) return text.length > 72 ? `${text.slice(0, 69)}…` : text;
      continue;
    }

    const fixed = TRIGGER_HINT[name];
    if (fixed !== undefined) {
      if (fixed) return fixed;
      continue;
    }

    if (name === "remove" || name === "delete") return "Removed";

    const pretty = name.replace(/_/g, " ");
    return pretty.length > 40 ? `${pretty.slice(0, 37)}…` : pretty;
  }

  return null;
}

/**
 * Tags for the card: net tags from comment timeline when present; otherwise `candidate_tags` only.
 * Merges server `candidate_tags` with comment-derived tags when both exist (union by case-insensitive key).
 */
export function deriveCardTags(
  comments: CandidateCommentEntry[] | null | undefined,
  candidate_tags: string[] | null | undefined,
): string[] {
  const serverTags = (candidate_tags ?? [])
    .map((t) => t.trim())
    .filter(Boolean);
  const list = Array.isArray(comments) ? comments : [];

  if (list.length > 0) {
    const fromComments = netTagsFromComments(list);
    const map = new Map<string, string>();
    for (const t of fromComments) {
      const k = normKey(t);
      if (k) map.set(k, t.trim());
    }
    for (const t of serverTags) {
      const k = normKey(t);
      if (k && !map.has(k)) map.set(k, t);
    }
    return [...map.values()].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  }

  return [...serverTags].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}
