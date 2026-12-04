import { getAccessToken } from "../auth/authStorage";
import { AGENT_OUTREACH_BASE_URL } from "./agentOutreach";
import { apiGetJson } from "./client";

export type CookieValidResponse = {
  status?: number;
  expired: boolean;
  message?: string;
  default_cookies?: string | null;
  /** API may spell this `is_availaible` */
  is_available?: boolean;
  is_availaible?: boolean;
};

export type DumpCookiesPayload = {
  user_id: string;
  user_agent: string;
  cookies_value: string;
};

function agentUrl(path: string): string {
  return `${AGENT_OUTREACH_BASE_URL.replace(/\/$/, "")}${path}`;
}

async function parseJsonResponse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
    if (typeof o.detail === "string" && o.detail.trim()) return o.detail.trim();
  }
  return fallback;
}

export async function checkLinkedInCookieValid(
  userId: string,
): Promise<CookieValidResponse> {
  const params = new URLSearchParams({ user_id: userId });
  const data = await apiGetJson<Record<string, unknown>>(
    `/linkedin/is-cookie-valid?${params.toString()}`,
  );

  return {
    status: typeof data.status === "number" ? data.status : undefined,
    expired: Boolean(data.expired),
    message: typeof data.message === "string" ? data.message : undefined,
    default_cookies:
      typeof data.default_cookies === "string" || data.default_cookies === null
        ? (data.default_cookies as string | null)
        : null,
    is_available:
      typeof data.is_available === "boolean"
        ? data.is_available
        : typeof data.is_availaible === "boolean"
          ? data.is_availaible
          : undefined,
    is_availaible:
      typeof data.is_availaible === "boolean" ? data.is_availaible : undefined,
  };
}

export async function dumpLinkedInCookies(
  payload: DumpCookiesPayload,
): Promise<unknown> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(agentUrl("/dump-cookies"), {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse(res);
  if (!res.ok) {
    throw new Error(
      errorMessage(data, `Failed to save LinkedIn cookies (${res.status})`),
    );
  }
  return data;
}
