import { getAccessToken } from "../auth/authStorage";
import { parseApiDateTime } from "../shared/localDateTime";
import { apiJson } from "./client";

export const AGENT_OUTREACH_BASE_URL =
  import.meta.env.VITE_AGENT_OUTREACH_URL?.trim() ||
  "https://pu-9a6b727adbcf446683a75391b5af7759.ecs.us-east-2.on.aws/agent";

export type LinkedInOutreachPayload = {
  user_id: string;
  batch_id: number;
  cookies_value: string;
  user_agent: string;
  profiles: Record<string, string>;
  msg: string;
};

export type LinkedInOutreachMessage = {
  id: string;
  body: string;
  /** Outreach `action_type`, or `status` when that is all the API sends. */
  status?: string;
  createdAt?: string;
  sentByUserId?: string;
  sentByName?: string;
  linkedinProfileUrl?: string;
  batchId?: number;
  requestId?: string;
  /** `true` sent, `false` failed, `null` still in progress. */
  isSent?: boolean | null;
  error?: string;
};

export type LinkedInOutreachSendResult = {
  message?: string;
  requested?: number;
  processed?: number;
  sentToday?: number;
  remainingQuotaAfter?: number;
  requestId?: string;
  status?: string;
  scheduled: boolean;
};

export type LinkedInOutreachBubbleKind =
  | "received"
  | "sent"
  | "pending"
  | "error";

/**
 * Outreach agent prepends `Hi {profileName},` from the `profiles` map.
 * Templates already include that greeting, so strip one leading copy before send.
 */
export function stripLinkedInGreetingPrefix(
  message: string,
  candidateName: string,
): string {
  const body = message.replace(/^\uFEFF/, "").trimStart();
  const name = candidateName.trim();
  if (!body || !name) return message.trim();

  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const prefix = new RegExp(
    `^Hi\\s+${escaped}\\s*,?\\s*(?:\\r?\\n)+`,
    "i",
  );
  const stripped = body.replace(prefix, "").trimStart();
  return stripped || body.trim();
}

/** Collapse consecutive duplicate greeting lines already stored in history. */
export function dedupeLeadingGreetingLines(message: string): string {
  const lines = message.replace(/\r\n/g, "\n").split("\n");
  if (lines.length < 2) return message;
  const first = lines[0]?.trim() ?? "";
  if (!/^Hi\s+.+,?\s*$/i.test(first)) return message;
  let i = 1;
  while (i < lines.length && lines[i].trim() === first) i += 1;
  if (i === 1) return message;
  return [...lines.slice(0, 1), ...lines.slice(i)].join("\n");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function pickNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
      const n = Number(value);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

/** `https://www.linkedin.com/in/name/` → `linkedin.com/in/name` so outreach lookup matches. */
export function canonicalLinkedInProfileUrl(raw: string): string {
  let value = raw.trim();
  if (!value) return "";
  value = value.replace(/^https?:\/\//i, "");
  value = value.replace(/^www\./i, "");
  value = value.split(/[?#]/)[0].replace(/\/+$/, "");
  value = value.replace(/^[a-z]{2}\.linkedin\.com/i, "linkedin.com");
  return value;
}

function pickIsSent(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (!normalized || normalized === "null") return null;
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return null;
}

/** `is_sent: true` is sent, `false` failed, empty or null is still in progress. */
export function linkedInOutreachBubbleKind(
  message: Pick<LinkedInOutreachMessage, "isSent" | "status">,
): LinkedInOutreachBubbleKind {
  const value = (message.status ?? "").trim().toLowerCase();
  if (value === "received" || value === "inbound" || value === "reply") {
    return "received";
  }
  if (message.isSent === true) return "sent";
  if (message.isSent === false) return "error";
  return "pending";
}

export function formatLinkedInOutreachStatus(
  message: Pick<LinkedInOutreachMessage, "isSent" | "status">,
): string {
  const kind = linkedInOutreachBubbleKind(message);
  if (kind === "received") return "Received";
  if (kind === "error") return "Error";
  if (kind === "sent") return "Sent";
  return "In progress";
}

export function readLinkedInSendResult(raw: unknown): LinkedInOutreachSendResult {
  const record = asRecord(raw);
  const status = pickString(record?.status);
  const message = pickString(record?.message);
  const normalized = (status ?? "").trim().toLowerCase();
  const scheduled =
    normalized === "accepted" ||
    normalized === "scheduled" ||
    normalized === "queued" ||
    normalized === "pending" ||
    /schedul/i.test(message ?? "");
  const remaining = pickNumber(record?.remaining_quota_after);
  return {
    message,
    requested: pickNumber(record?.requested),
    processed: pickNumber(record?.processed),
    sentToday: pickNumber(record?.sent_today),
    remainingQuotaAfter: remaining,
    requestId: pickString(record?.request_id),
    status,
    scheduled,
  };
}

export function mergeLinkedInOutreachMessages(
  current: LinkedInOutreachMessage[],
  fetched: LinkedInOutreachMessage[],
): LinkedInOutreachMessage[] {
  if (fetched.length === 0) return current;
  const fetchedRequests = new Set(
    fetched
      .map((item) => item.requestId)
      .filter((id): id is string => Boolean(id)),
  );
  const pending = current.filter((item) => {
    if (!item.id.startsWith("local-")) return false;
    if (item.requestId && fetchedRequests.has(item.requestId)) return false;
    return true;
  });
  return [...fetched, ...pending];
}

export function linkedInSendNotice(result: LinkedInOutreachSendResult): string {
  if (result.scheduled) {
    const detail = result.message?.trim();
    const quota =
      result.remainingQuotaAfter != null
        ? `${result.remainingQuotaAfter} send${result.remainingQuotaAfter === 1 ? "" : "s"} left today.`
        : "";
    if (detail && quota) return `${detail} ${quota}`;
    if (detail) return detail;
    if (quota) return `LinkedIn message scheduled. ${quota}`;
    return "LinkedIn message scheduled.";
  }
  return result.message?.trim() || "LinkedIn message sent.";
}

/** Store as ISO-UTC so UI always converts to local the same way. */
function normalizeOutreachCreatedAt(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const d = parseApiDateTime(raw);
  return d ? d.toISOString() : raw;
}

function outreachMessageList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const record = asRecord(raw);
  if (!record) return [];
  if (Array.isArray(record.messages)) return record.messages;
  if (Array.isArray(record.items)) return record.items;
  if (Array.isArray(record.data)) return record.data;
  const nested = asRecord(record.data);
  if (nested && Array.isArray(nested.messages)) return nested.messages;
  if (nested && Array.isArray(nested.items)) return nested.items;
  return [];
}

export function normalizeLinkedInOutreachMessages(
  raw: unknown,
): LinkedInOutreachMessage[] {
  const list = outreachMessageList(raw);

  return list
    .map((item, index): LinkedInOutreachMessage | null => {
      const o = asRecord(item) ?? {};
      const idRaw = o.id ?? o.message_id ?? `${index}`;
      const body =
        pickString(o.msg, o.message, o.body, o.text, o.content) ?? "";
      if (!body) return null;
      return {
        id: String(idRaw),
        body,
        status: pickString(o.action_type, o.status, o.delivery_status),
        createdAt: normalizeOutreachCreatedAt(
          pickString(o.created_at, o.sent_at, o.timestamp, o.updated_at),
        ),
        sentByUserId: pickString(o.user_id, o.sent_by_user_id, o.created_by_id),
        sentByName: pickString(
          o.sent_by_name,
          o.user_name,
          o.sender_name,
          o.created_by_name,
        ),
        linkedinProfileUrl: pickString(
          o.linkedin_profile_url,
          o.profile_url,
          o.linkedin,
        ),
        batchId: pickNumber(
          o.job_batch_id,
          o.batch_id,
          o.external_job_batch_id,
        ),
        requestId: pickString(o.request_id),
        isSent: pickIsSent(o.is_sent),
        error: pickString(o.error),
      };
    })
    .filter((item): item is LinkedInOutreachMessage => item != null);
}

async function fetchLinkedInOutreachMessagesForUrl(
  linkedinProfileUrl: string,
  jobId?: number | null,
  ): Promise<LinkedInOutreachMessage[]> {
  const params = new URLSearchParams({
    linkedin_profile_url: linkedinProfileUrl,
  });
  if (jobId != null && Number.isFinite(jobId)) {
    params.set("job_id", String(jobId));
  }
  const res = await apiJson<unknown>(
    `/linkedin/outreach-messages?${params.toString()}`,
  );
  return normalizeLinkedInOutreachMessages(res);
}

export async function fetchLinkedInOutreachMessages(
  linkedinProfileUrl: string,
  jobId?: number | null,
): Promise<LinkedInOutreachMessage[]> {
  const raw = linkedinProfileUrl.trim();
  const canonical = canonicalLinkedInProfileUrl(raw);
  const primary = canonical || raw;
  if (!primary) return [];
  const first = await fetchLinkedInOutreachMessagesForUrl(primary, jobId);
  if (first.length > 0 || !raw || raw === primary) return first;
  return fetchLinkedInOutreachMessagesForUrl(raw, jobId);
}

export async function sendLinkedInOutreachMessage(
  payload: LinkedInOutreachPayload,
): Promise<LinkedInOutreachSendResult> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(
    `${AGENT_OUTREACH_BASE_URL.replace(/\/$/, "")}/candidate-outreaching/send-msg`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  );
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const message =
      data &&
      typeof data === "object" &&
      "detail" in data &&
      typeof (data as { detail?: unknown }).detail === "string"
        ? String((data as { detail: string }).detail)
        : data &&
            typeof data === "object" &&
            "message" in data &&
            typeof (data as { message?: unknown }).message === "string"
          ? String((data as { message: string }).message)
          : `Failed to send LinkedIn message (${res.status})`;
    throw new Error(message);
  }
  return readLinkedInSendResult(data);
}
