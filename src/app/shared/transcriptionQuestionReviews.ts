export type TranscriptionQuestionReview = {
  question: string;
  answered: boolean;
  summary: string;
  rating?: number;
};

function readString(
  record: Record<string, unknown>,
  keys: string[],
): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

function readRating(record: Record<string, unknown>): number | undefined {
  const raw = record.rating ?? record.score;
  if (raw == null) return undefined;
  const num =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number.parseFloat(raw)
        : Number.NaN;
  return Number.isFinite(num) ? num : undefined;
}

function readAnswered(
  record: Record<string, unknown>,
  summary: string,
): boolean {
  if (typeof record.answered === "boolean") return record.answered;
  return summary.length > 0;
}

export function normalizeQuestionReviews(
  raw: unknown,
): TranscriptionQuestionReview[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item): TranscriptionQuestionReview | null => {
      if (typeof item !== "object" || item == null) return null;
      const record = item as Record<string, unknown>;
      const question = readString(record, ["question", "question_text", "q"]);
      if (!question) return null;

      const summary = readString(record, [
        "summary",
        "answer",
        "answer_text",
        "review",
        "feedback",
        "response",
        "comment",
      ]);
      const answered = readAnswered(record, summary);
      const rating = readRating(record);

      return {
        question,
        answered,
        summary,
        ...(rating != null ? { rating } : {}),
      };
    })
    .filter((item): item is TranscriptionQuestionReview => item != null);
}
