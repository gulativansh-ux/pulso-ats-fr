export type CandidateLanguageEntry = {
  lang: string;
  style: string | null;
};

export type CandidateLanguageApiItem =
  | string
  | { lang?: string; style?: string | null };

export const CANDIDATE_LANGUAGE_STYLE_OPTIONS = [
  { value: "fluent", label: "Fluent" },
  { value: "advance", label: "Advance" },
  { value: "intermediate", label: "Intermediate" },
  { value: "not good", label: "Not good" },
] as const;

export type CandidateLanguageStyleValue =
  (typeof CANDIDATE_LANGUAGE_STYLE_OPTIONS)[number]["value"];

export function formatCandidateLanguageStyleLabel(
  style: string | null | undefined,
): string {
  const raw = (style ?? "").trim();
  if (!raw) return "";
  const normalized = raw.toLowerCase();
  const match = CANDIDATE_LANGUAGE_STYLE_OPTIONS.find(
    (option) => option.value === normalized,
  );
  if (match) return match.label;
  if (normalized === "not fluent") return "Not fluent";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** Normalize API language (legacy string[] or object[]). */
export function normalizeCandidateLanguageFromApi(
  raw: unknown,
): CandidateLanguageEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): CandidateLanguageEntry | null => {
      if (typeof item === "string") {
        const lang = item.trim();
        return lang ? { lang, style: null } : null;
      }
      if (item && typeof item === "object") {
        const o = item as { lang?: unknown; style?: unknown };
        const lang = String(o.lang ?? "").trim();
        if (!lang) return null;
        const styleRaw = o.style;
        const style =
          styleRaw == null || String(styleRaw).trim() === ""
            ? null
            : String(styleRaw).trim();
        return { lang, style };
      }
      return null;
    })
    .filter((entry): entry is CandidateLanguageEntry => entry != null);
}

export function formatCandidateLanguageDisplay(
  entries: CandidateLanguageEntry[] | undefined,
): string {
  if (!entries?.length) return "";
  return entries
    .map((entry) => {
      const lang = entry.lang.trim();
      if (!lang) return "";
      const style = formatCandidateLanguageStyleLabel(entry.style);
      return style ? `${lang} (${style})` : lang;
    })
    .filter(Boolean)
    .join(", ");
}

export function serializeCandidateLanguageForApi(
  entries: CandidateLanguageEntry[],
): Array<{ lang: string; style: string | null }> {
  return entries
    .map((entry) => ({
      lang: entry.lang.trim(),
      style: entry.style?.trim() ? entry.style.trim() : null,
    }))
    .filter((entry) => entry.lang.length > 0);
}
