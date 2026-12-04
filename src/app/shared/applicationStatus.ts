export type ApplicationStatus =
  | "in_consideration"
  | "underrated"
  | "rejected"
  | "rejected_by_recruiter"
  | "withdrawn_by_candidate"
  | (string & {});

export const APPLICATION_STATUS_OPTIONS: ReadonlyArray<{
  value: ApplicationStatus;
  label: string;
}> = [
  { value: "in_consideration", label: "In consideration" },
  { value: "underrated", label: "Underrated" },
  /** UI-only value — opens the reject modal; API still uses rejected_by_* / withdrawn_*. */
  { value: "rejected", label: "Rejected" },
];

export function normalizeApplicationStatus(
  raw: string | null | undefined,
): ApplicationStatus {
  const value = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!value) return "in_consideration";
  if (
    value === "in_consideration" ||
    value === "inconsideration" ||
    value === "consideration"
  ) {
    return "in_consideration";
  }
  if (value === "underrated") return "underrated";
  if (value === "rejected") return "rejected";
  if (
    value === "rejected_by_recruiter" ||
    value === "rejected_by_us" ||
    value === "rejected_by_company"
  ) {
    return "rejected_by_recruiter";
  }
  if (
    value === "withdrawn_by_candidate" ||
    value === "rejected_by_candidate"
  ) {
    return "withdrawn_by_candidate";
  }
  return value as ApplicationStatus;
}

export function formatApplicationStatusLabel(
  raw: string | null | undefined,
): string {
  const value = normalizeApplicationStatus(raw);
  switch (value) {
    case "in_consideration":
      return "In consideration";
    case "underrated":
      return "Underrated";
    case "rejected":
      return "Rejected";
    case "rejected_by_recruiter":
      return "Rejected by us";
    case "withdrawn_by_candidate":
      return "Rejected by the candidate";
    default:
      return value
        .split(/[\s_-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ");
  }
}

export function applicationStatusPillModifier(
  raw: string | null | undefined,
): string {
  const value = normalizeApplicationStatus(raw).toLowerCase();
  if (value === "in_consideration") {
    return "candidate-application-status-pill--consideration";
  }
  if (value === "underrated") {
    return "candidate-application-status-pill--underrated";
  }
  if (value === "rejected_by_recruiter") {
    return "candidate-application-status-pill--rejected";
  }
  if (value === "withdrawn_by_candidate") {
    return "candidate-application-status-pill--withdrawn";
  }
  return "candidate-application-status-pill--default";
}

export function isTerminalApplicationStatus(
  raw: string | null | undefined,
): boolean {
  const value = normalizeApplicationStatus(raw).toLowerCase();
  return (
    value === "rejected_by_recruiter" || value === "withdrawn_by_candidate"
  );
}

export function formatRejectedAt(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.trim();
  return d.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
