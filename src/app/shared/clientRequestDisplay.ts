/** Parse datetimes returned by client-requests API (ISO, space-separated, +00, etc.). */
export function parseClientRequestApiDate(value?: string | null): Date | null {
  if (!value?.trim()) return null;
  let normalized = value.trim();
  if (!normalized.includes("T")) {
    normalized = normalized.replace(" ", "T");
  }
  normalized = normalized.replace(/([+-]\d{2})(?::?(\d{2})?)$/, (_, h, m) =>
    m != null && m !== "" ? `${h}:${m}` : `${h}:00`,
  );
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatClientRequestDateTime(value?: string | null): string {
  const d = parseClientRequestApiDate(value);
  if (!d) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatClientRequestDate(value?: string | null): string {
  const d = parseClientRequestApiDate(value);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatClientRequestDateParts(
  value?: string | null,
): { date: string; time: string } | null {
  const d = parseClientRequestApiDate(value);
  if (!d) return null;
  return {
    date: d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

/** API returns `{ slots: string[] }` or occasionally a bare array. */
export function parseProposedInterviewSlots(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  }
  if (raw && typeof raw === "object") {
    const slots = (raw as { slots?: unknown }).slots;
    if (Array.isArray(slots)) {
      return slots.filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0,
      );
    }
  }
  return [];
}

export function parseStringArrayField(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => (typeof x === "string" ? x.trim() : String(x).trim()))
    .filter(Boolean);
}

export function parseOfferEquipmentDetails(raw: unknown): string[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((x) => (typeof x === "string" ? x.trim() : String(x).trim()))
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function isOfferClientRequestType(requestType?: string): boolean {
  const rt = (requestType || "").toLowerCase().trim();
  return rt === "send_offer" || rt === "offer";
}

export function proposedInterviewSlotsHint(count: number): string | null {
  if (count <= 0) return null;
  return `${count} alt. time${count === 1 ? "" : "s"}`;
}
