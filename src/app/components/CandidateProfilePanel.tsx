import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  ExternalLink,
  FileCheck,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  Trash2,
  Phone,
  ScrollText,
  Plus,
  Paperclip,
  Send,
  Share2,
  Star,
  User,
  Briefcase,
  X,
} from "lucide-react";
import { CandidateAvatarImg } from "../shared/CandidateAvatarImg";
import { formatSourcedDate } from "../shared/candidateDetailApi";
import { formatLocalDateTime } from "../shared/localDateTime";
import { RATING_STAR_COLORS } from "../shared/ratingStars";
import { RatingStarsDisplay } from "../shared/RatingStarsDisplay";
import { DeleteCandidateFromJobButton } from "./DeleteCandidateFromJobButton";
import { ShareCandidateModal } from "./ShareCandidateModal";
import { DriveImportModal, type DriveInterviewFile } from "./DriveImportModal";
import { driveHeaders } from "../api/googleDrive";
import { CreateOfferModal } from "./CreateOfferModal";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFormData, apiJson } from "../api/client";
import {
  canonicalLinkedInProfileUrl,
  dedupeLeadingGreetingLines,
  fetchLinkedInOutreachMessages,
  formatLinkedInOutreachStatus,
  linkedInOutreachBubbleKind,
  linkedInSendNotice,
  mergeLinkedInOutreachMessages,
  sendLinkedInOutreachMessage,
  stripLinkedInGreetingPrefix,
  type LinkedInOutreachMessage,
} from "../api/agentOutreach";
import { uploadCandidateCommentAttachment } from "../api/candidateComments";
import {
  sendEmail,
  uploadEmailAttachment,
  validateEmailAttachment,
  type EmailAttachmentRef,
} from "../api/email";
import {
  buildPrepSheetDocxBlob,
  prepSheetDocxFileName,
} from "../api/prepSheetDocx";
import {
  listPrepSheetsForCandidate,
  prepSheetDocumentPath,
  prepSheetDocumentTitle,
  type PrepSheetResponse,
} from "../api/prepSheets";
import { useAuth } from "../auth/AuthContext";
import { isCompanyScopedRole, canManageCandidateShare, type UserRole } from "../auth/types";
import { CookieExpiredModal } from "../shared/CookieExpiredModal";
import { useLinkedInCookie } from "../shared/LinkedInCookieContext";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal, ModalFooter } from "../ui/Modal";
import { RichTextEditor } from "../ui/RichTextEditor";
import { Select } from "../ui/Select";
import { Textarea } from "../ui/Textarea";
import { cn } from "../ui/cn";
import { useTheme } from "../theme/ThemeContext";
import type { BrandLogoVariant } from "./brand/brandAssets";
import {
  extractCommentText,
  type CandidateCommentEntry,
} from "../shared/candidateComments";
import {
  CANDIDATE_LANGUAGE_STYLE_OPTIONS,
  formatCandidateLanguageStyleLabel,
  normalizeCandidateLanguageFromApi,
  serializeCandidateLanguageForApi,
  type CandidateLanguageEntry,
} from "../shared/candidateLanguage";
import {
  APPLICATION_STATUS_OPTIONS,
  applicationStatusPillModifier,
  formatApplicationStatusLabel,
  isTerminalApplicationStatus,
  normalizeApplicationStatus,
} from "../shared/applicationStatus";
import {
  formatPipelineStageLabel,
  isKnownPipelineStageId,
  normalizePipelineStageId,
  toPipelineStageApiStatus,
} from "../shared/pipelineStage";
import {
  normalizeQuestionReviews,
  type TranscriptionQuestionReview,
} from "../shared/transcriptionQuestionReviews";
import {
  updateCandidateResume,
  validateCandidateResumeFile,
} from "../shared/candidateResume";
import {
  updateCandidateEvaluation,
  updateCandidateInterviewQuestions,
  type CandidateInterviewQuestionPatchItem,
} from "../shared/candidateEvaluation";

/** One prep question after API normalization (supports legacy string[] or rich objects). */
export type NormalizedInterviewQuestionItem = {
  question: string;
  rephrase1: string;
  rephrase2: string;
  whyThisQuestion: string;
};

type EditableInterviewQuestion = {
  question: string;
  rephrase1: string;
  rephrase2: string;
  whyThisQuestion: string;
};

function CandidateEvaluationTab({
  candidateId,
  jobId,
  canEdit,
  displayRating,
  ratingColor,
  structuredEvaluation,
  evaluationHtml,
  onUpdated,
}: {
  candidateId?: number;
  jobId: number | null;
  canEdit: boolean;
  displayRating: number;
  ratingColor?: "light" | "dark";
  structuredEvaluation: ExtractedCandidateData["evaluation"] | undefined;
  evaluationHtml: string;
  onUpdated: (nextHtml: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftHtml, setDraftHtml] = useState(evaluationHtml);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editing) return;
    setDraftHtml(evaluationHtml);
    setError(null);
  }, [evaluationHtml, editing]);

  const handleStartEdit = () => {
    setDraftHtml(evaluationHtml || "");
    setError(null);
    setEditing(true);
  };

  const handleCancel = () => {
    setDraftHtml(evaluationHtml || "");
    setError(null);
    setEditing(false);
  };

  const handleSave = useCallback(async () => {
    if (!canEdit || candidateId == null || jobId == null) return;
    setSaving(true);
    setError(null);
    try {
      const res = await updateCandidateEvaluation({
        candidateId,
        jobId,
        evaluationHtml: draftHtml,
      });
      const next = (res.evaluation ?? "").trim();
      onUpdated(next);
      setEditing(false);
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to update evaluation";
      setError(msg);
    } finally {
      setSaving(false);
    }
  }, [canEdit, candidateId, jobId, draftHtml, onUpdated]);

  return (
    <div className="candidate-profile-eval-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RatingStars rating={displayRating} colorVariant={ratingColor} />
          <span className="font-semibold text-[var(--text-primary)]">
            Evaluation
          </span>
        </div>
        {canEdit ? (
          editing ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleCancel}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Pencil className="h-4 w-4" />}
              onClick={handleStartEdit}
            >
              Edit
            </Button>
          )
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {editing ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-3)] p-3">
          <RichTextEditor
            value={draftHtml}
            onChange={setDraftHtml}
            placeholder="Write evaluation…"
          />
        </div>
      ) : evaluationHtml?.trim() ? (
        <div
          className="candidate-eval-prose"
          dangerouslySetInnerHTML={{ __html: evaluationHtml }}
        />
      ) : structuredEvaluation ? (
        <>
          <div className="flex items-center gap-2">
            <RatingStars rating={displayRating} colorVariant={ratingColor} />
            <span className="font-semibold text-[var(--text-primary)]">
              Rating: {structuredEvaluation.rating}/5
            </span>
          </div>
          <Section
            icon={<Check className="h-4 w-4 text-emerald-500" />}
            title="Strengths"
          >
            <ul className="candidate-eval-section__list">
              {structuredEvaluation.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </Section>
          <Section
            icon={<AlertTriangle className="h-4 w-4 text-amber-500" />}
            title="Verifiable Gaps & Areas for Technical Vetting"
          >
            <ul className="candidate-eval-section__list">
              {structuredEvaluation.gaps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </Section>
          <Section title="Recommended">
            <p className="candidate-eval-section__text">
              {structuredEvaluation.recommended}
            </p>
          </Section>
        </>
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-3)] p-6 text-sm text-[var(--text-muted)]">
          Evaluation is not available yet.
        </div>
      )}
    </div>
  );
}

function CandidateInterviewQuestionsTab({
  candidateId,
  jobId,
  canEdit,
  displayJobTitle,
  rawQuestions,
  onUpdated,
}: {
  candidateId?: number;
  jobId: number | null;
  canEdit: boolean;
  displayJobTitle: string;
  rawQuestions: unknown;
  onUpdated: (nextQuestions: unknown) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EditableInterviewQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalized = useMemo(
    () => normalizeInterviewQuestionsByLevel(rawQuestions),
    [rawQuestions],
  );

  useEffect(() => {
    if (editing) return;
    const medium = normalized?.medium ?? [];
    const hard = normalized?.hard ?? [];
    const next: EditableInterviewQuestion[] = [...medium, ...hard].map((q) => ({
      question: q.question,
      rephrase1: q.rephrase1,
      rephrase2: q.rephrase2,
      whyThisQuestion: q.whyThisQuestion,
    }));
    setDraft(next.length ? next : []);
    setError(null);
  }, [editing, normalized]);

  const canSave = canEdit && candidateId != null && jobId != null;

  const handleStartEdit = () => {
    setEditing(true);
    setError(null);
  };

  const handleCancel = () => {
    setEditing(false);
    setError(null);
  };

  const handleAdd = () => {
    setDraft((prev) => [
      ...prev,
      { question: "", rephrase1: "", rephrase2: "", whyThisQuestion: "" },
    ]);
  };

  const handleRemove = (idx: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleChange = (
    idx: number,
    key: keyof EditableInterviewQuestion,
    value: string,
  ) => {
    setDraft((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, [key]: value } : q)),
    );
  };

  const handleSave = useCallback(async () => {
    if (!canSave || candidateId == null || jobId == null) return;
    setSaving(true);
    setError(null);
    try {
      const payload: CandidateInterviewQuestionPatchItem[] = draft
        .map((q) => ({
          question: q.question.trim(),
          rephrase_1: q.rephrase1.trim(),
          rephrase_2: q.rephrase2.trim(),
          why_this_question: q.whyThisQuestion.trim(),
        }))
        .filter((q) => q.question.length > 0);

      const res = await updateCandidateInterviewQuestions({
        candidateId,
        jobId,
        interviewQuestions: payload,
      });
      onUpdated(res.interview_questions);
      setEditing(false);
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to update interview questions";
      setError(msg);
    } finally {
      setSaving(false);
    }
  }, [canSave, candidateId, jobId, draft, onUpdated]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-muted)]">
          Prep sheet questions tailored to{" "}
          <strong className="text-[var(--text-primary)]">{displayJobTitle}</strong>{" "}
          and candidate profile.
        </p>
        {canEdit ? (
          editing ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleCancel}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving || !canSave}
                onClick={() => void handleSave()}
              >
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {normalized &&
              (normalized.medium.length > 0 || normalized.hard.length > 0) ? (
                <CopyToClipboardIconButton
                  getText={() =>
                    formatInterviewQuestionsForClipboard(normalized)
                  }
                  label="Copy all interview questions"
                />
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Pencil className="h-4 w-4" />}
                onClick={handleStartEdit}
              >
                Edit
              </Button>
            </div>
          )
        ) : normalized &&
          (normalized.medium.length > 0 || normalized.hard.length > 0) ? (
          <CopyToClipboardIconButton
            getText={() => formatInterviewQuestionsForClipboard(normalized)}
            label="Copy all interview questions"
          />
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {editing ? (
        <div className="space-y-4">
          {draft.length > 0 ? (
            <ul className="space-y-4">
              {draft.map((q, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg-3)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <label className="form-field-label">
                        Question
                      </label>
                      <Input
                        value={q.question}
                        onChange={(e) =>
                          handleChange(idx, "question", e.target.value)
                        }
                        className="mt-1.5"
                        placeholder="Enter question…"
                      />

                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="form-field-label">
                            Rephrase 1
                          </label>
                          <Input
                            value={q.rephrase1}
                            onChange={(e) =>
                              handleChange(idx, "rephrase1", e.target.value)
                            }
                            className="mt-1.5"
                            placeholder="Optional…"
                          />
                        </div>
                        <div>
                          <label className="form-field-label">
                            Rephrase 2
                          </label>
                          <Input
                            value={q.rephrase2}
                            onChange={(e) =>
                              handleChange(idx, "rephrase2", e.target.value)
                            }
                            className="mt-1.5"
                            placeholder="Optional…"
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="form-field-label">
                          Why this question
                        </label>
                        <Textarea
                          value={q.whyThisQuestion}
                          onChange={(e) =>
                            handleChange(idx, "whyThisQuestion", e.target.value)
                          }
                          className="mt-1.5"
                          rows={3}
                          placeholder="Optional…"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      className="candidate-resume-viewer__icon-btn"
                      title="Remove question"
                      aria-label="Remove question"
                      onClick={() => handleRemove(idx)}
                      disabled={saving}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-3)] p-6 text-sm text-[var(--text-muted)]">
              No questions yet. Add your first question.
            </div>
          )}

          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              disabled={saving}
              onClick={handleAdd}
            >
              Add question
            </Button>
          </div>
        </div>
      ) : normalized &&
        (normalized.medium.length > 0 || normalized.hard.length > 0) ? (
        <div className="space-y-8">
          {normalized.medium.length > 0 && (
            <Section title="Medium">
              <ul className="space-y-4">
                {normalized.medium.map((q, i) => (
                  <li key={`m-${i}-${q.question.slice(0, 24)}`}>
                    <InterviewQuestionCard
                      index={i}
                      question={q}
                      idPrefix={`m-${i}`}
                    />
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {normalized.hard.length > 0 && (
            <Section title="Hard">
              <ul className="space-y-4">
                {normalized.hard.map((q, i) => (
                  <li key={`h-${i}-${q.question.slice(0, 24)}`}>
                    <InterviewQuestionCard
                      index={i}
                      question={q}
                      idPrefix={`h-${i}`}
                    />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-3)] p-6 text-sm text-[var(--text-muted)]">
          Interview questions are not available yet.
        </div>
      )}
    </div>
  );
}

function normalizeInterviewLevelItems(
  items: unknown,
): NormalizedInterviewQuestionItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    if (typeof item === "string") {
      return {
        question: item,
        rephrase1: "",
        rephrase2: "",
        whyThisQuestion: "",
      };
    }
    if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      return {
        question: String(o.question ?? ""),
        rephrase1: String(o.rephrase_1 ?? o.rephrase1 ?? ""),
        rephrase2: String(o.rephrase_2 ?? o.rephrase2 ?? ""),
        whyThisQuestion: String(o.why_this_question ?? o.whyThisQuestion ?? ""),
      };
    }
    return {
      question: "",
      rephrase1: "",
      rephrase2: "",
      whyThisQuestion: "",
    };
  });
}

/**
 * Accepts API `interview_questions`: either legacy `string[]` per level or
 * `{ question, rephrase_1, rephrase_2, why_this_question }[]`.
 */
export function normalizeInterviewQuestionsByLevel(
  raw: unknown,
):
  | {
      medium: NormalizedInterviewQuestionItem[];
      hard: NormalizedInterviewQuestionItem[];
    }
  | undefined {
  // API can return either a level-grouped object `{ medium, hard }`
  // or a flat array of questions (treat as `medium`).
  if (Array.isArray(raw)) {
    const medium = normalizeInterviewLevelItems(raw);
    if (medium.length === 0) return undefined;
    return { medium, hard: [] };
  }
  if (raw == null || typeof raw !== "object") return undefined;
  const o = raw as { medium?: unknown; hard?: unknown };
  const medium = normalizeInterviewLevelItems(o.medium);
  const hard = normalizeInterviewLevelItems(o.hard);
  if (medium.length === 0 && hard.length === 0) return undefined;
  return { medium, hard };
}

export type ExtractedCandidateData = {
  candidateId?: number;
  jobId?: number;
  companyId?: number;
  name: string;
  email: string;
  phone: string;
  linkedIn: string;
  address: string;
  tags: string[];
  seniority?: string;
  salaryExpectation?: string;
  englishLevel?: string;
  summary: string[];
  /** Summary as HTML (from API) */
  summaryHtml?: string;
  /** Structured evaluation (rating, strengths, gaps, recommended) */
  evaluation?: {
    rating: number;
    strengths: string[];
    gaps: string[];
    recommended: string;
  };
  /** Raw evaluation text from API when not structured */
  evaluationText?: string;
  reviewOutcome?: {
    rating: number;
    points: Array<{ text: string; type: "strength" | "consideration" }>;
    recommended: string;
  };
  interviewQuestions?: Array<{
    question: string;
    rephrase: string[];
    whyThisQuestion: string;
  }>;
  /** API `interview_questions` (string[] or rich objects per level); normalized in UI */
  interviewQuestionsByLevel?: unknown;
  resumeUrl?: string;
  language?: CandidateLanguageEntry[];
  /** Transcript from API (pre-filled) */
  transcript?: string;
  /** Transcript review HTML from API */
  transcriptReviewHtml?: string;
  transcriptReviewRating?: number;
  /** Per-question transcript review from API */
  transcriptQuestionReviews?: TranscriptionQuestionReview[];
  /** Parsed rating for stars (1-5) */
  ratingDisplay?: number;
  /** API `rating_color`: light = light yellow stars, dark = dark yellow stars */
  ratingColor?: "light" | "dark";
  github?: string;
  /** Stage/status from API, normalized to a pipeline id (e.g. first, client_review, hired). */
  stage?: string;
  /** Application outcome separate from pipeline stage */
  applicationStatus?: string;
  rejectionReason?: string;
  rejectionNote?: string;
  rejectedAt?: string;
  /** Job title from API (overrides prop when present) */
  jobTitle?: string;
  /** When the candidate was added (ISO) */
  createdAt?: string;
  /** Sourcing channel label */
  source?: string;
  /** LinkedIn outreach session from candidate API */
  cookiesValue?: string;
  userAgent?: string;
  batchId?: number;
  /** Candidate videos from API */
  videos?: CandidateVideoItem[];
  billRate?: number;
};

type CandidateVideoItem = {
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
};

function candidateVideoKey(video: CandidateVideoItem, index: number): string {
  if (typeof video.id === "number" && Number.isFinite(video.id)) {
    return `video-id-${video.id}`;
  }
  const url = (video.view_url ?? "").trim();
  const name = (video.filename ?? "").trim();
  return `video-${index}-${url || name || "item"}`;
}

type InitCandidateVideoUploadResponse = {
  bucket_name: string;
  object_path: string;
  signed_upload_url: string;
  token: string;
  expires_in_seconds: number;
  max_size_bytes: number;
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  const decimals = value >= 10 || exponent === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[exponent]}`;
}

export type TabId =
  | "evaluation"
  | "interview-questions"
  | "messages"
  | "comments"
  | "interview-request"
  | "review-outcome"
  | "resume";

type ClientRequestType = "interview_request" | "send_offer";

const MAX_INTERVIEW_SLOTS = 5;

function parseInterviewSlotDatetime(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  return Number.isFinite(d.getTime()) ? d : null;
}

function hasFilledInterviewSlot(slots: string[]): boolean {
  return slots.length > 0;
}

function splitOfferDescriptionLines(text: string): string[] {
  return text
    .split(/[\r\n,]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function formatInterviewSlotChipLabel(datetimeLocal: string): string {
  const d = parseInterviewSlotDatetime(datetimeLocal);
  if (!d) return datetimeLocal;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function InterviewSlotChipPicker({
  value,
  onChange,
  maxSlots,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  maxSlots: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addSlot = useCallback(() => {
    if (!draft.trim()) return;
    const parsed = parseInterviewSlotDatetime(draft);
    if (!parsed) {
      setDraftError("Please pick a valid date and time.");
      return;
    }
    if (value.length >= maxSlots) {
      setDraftError(`You can add up to ${maxSlots} times.`);
      return;
    }
    const draftMs = parsed.getTime();
    if (value.some((slot) => parseInterviewSlotDatetime(slot)?.getTime() === draftMs)) {
      setDraftError("This time is already added.");
      setDraft("");
      return;
    }
    onChange([...value, draft]);
    setDraft("");
    setDraftError(null);
  }, [draft, maxSlots, onChange, value]);

  const removeSlot = useCallback(
    (index: number) => {
      onChange(value.filter((_, i) => i !== index));
      setDraftError(null);
    },
    [onChange, value],
  );

  return (
    <div className={cn("equipment-chip-picker", disabled && "equipment-chip-picker--disabled")}>
      <div className="equipment-chip-picker__row">
        <input
          ref={inputRef}
          id="interview-slot-datetime"
          type="datetime-local"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setDraftError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSlot();
            }
          }}
          className="input equipment-chip-picker__input"
          disabled={disabled || value.length >= maxSlots}
          aria-label="Interview date and time"
        />
        <Button
          type="button"
          size="sm"
          className="equipment-chip-picker__add"
          disabled={disabled || !draft.trim() || value.length >= maxSlots}
          icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
          onClick={addSlot}
        >
          Add
        </Button>
      </div>
      {draftError ? (
        <p className="candidate-client-request__field-hint text-rose-400">{draftError}</p>
      ) : (
        <p className="candidate-client-request__field-hint">
          First time added is primary; add up to {maxSlots} options.
        </p>
      )}
      {value.length > 0 ? (
        <div
          className="equipment-chip-picker__chips"
          role="list"
          aria-label="Proposed interview times"
        >
          {value.map((slot, index) => (
            <span
              key={`${slot}-${index}`}
              className={cn(
                "equipment-chip-picker__chip equipment-chip-picker__chip--slot",
                index === 0 && "equipment-chip-picker__chip--primary",
              )}
              role="listitem"
            >
              {index === 0 ? (
                <span className="equipment-chip-picker__chip-tag">Primary</span>
              ) : null}
              <span>{formatInterviewSlotChipLabel(slot)}</span>
              <button
                type="button"
                className="equipment-chip-picker__chip-remove"
                aria-label={`Remove ${formatInterviewSlotChipLabel(slot)}`}
                disabled={disabled}
                onClick={() => removeSlot(index)}
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const DEFAULT_OFFER_JOB_EQUIPMENT = ["laptop", "mouse", "headphones"];

function EquipmentChipInput({
  id,
  value,
  onChange,
  placeholder,
  disabled,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const addChip = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const exists = value.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) return;
      onChange([...value, trimmed]);
      setInput("");
    },
    [onChange, value],
  );

  const removeChip = useCallback(
    (index: number) => {
      onChange(value.filter((_, i) => i !== index));
    },
    [onChange, value],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addChip(input);
      } else if (e.key === "Backspace" && !input && value.length > 0) {
        removeChip(value.length - 1);
      }
    },
    [addChip, input, removeChip, value.length],
  );

  const handleAddClick = useCallback(() => {
    addChip(input);
  }, [addChip, input]);

  return (
    <div className={cn("equipment-chip-picker", disabled && "equipment-chip-picker--disabled")}>
      <div className="equipment-chip-picker__row">
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (input.trim()) addChip(input);
          }}
          placeholder={placeholder}
          className="input equipment-chip-picker__input"
          disabled={disabled}
          aria-label={ariaLabel}
        />
        <Button
          type="button"
          size="sm"
          className="equipment-chip-picker__add"
          disabled={disabled || !input.trim()}
          icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
          onClick={handleAddClick}
        >
          Add
        </Button>
      </div>
      {value.length > 0 ? (
        <div className="equipment-chip-picker__chips" role="list" aria-label="Added equipment">
          {value.map((chip, index) => (
            <span key={`${chip}-${index}`} className="equipment-chip-picker__chip" role="listitem">
              {chip}
              <button
                type="button"
                className="equipment-chip-picker__chip-remove"
                aria-label={`Remove ${chip}`}
                disabled={disabled}
                onClick={() => removeChip(index)}
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function EquipmentSavedSummary({
  jobEquipment,
  descriptionSpecs,
  onEdit,
  disabled,
}: {
  jobEquipment: string[];
  descriptionSpecs: string;
  onEdit: () => void;
  disabled?: boolean;
}) {
  const specLines = splitOfferDescriptionLines(descriptionSpecs);

  return (
    <div className="candidate-client-request__equipment-summary">
      <div className="candidate-client-request__equipment-summary-head">
        <span className="form-field-label">Equipment</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          icon={<Pencil className="h-3.5 w-3.5" aria-hidden />}
          onClick={onEdit}
        >
          Edit
        </Button>
      </div>
      <div
        className="equipment-chip-picker__chips equipment-chip-picker__chips--readonly"
        role="list"
        aria-label="Selected equipment"
      >
        {jobEquipment.map((chip) => (
          <span
            key={chip}
            className="equipment-chip-picker__chip equipment-chip-picker__chip--readonly"
            role="listitem"
          >
            {chip}
          </span>
        ))}
      </div>
      {specLines.length > 0 ? (
        <div className="candidate-client-request__equipment-summary-specs">
          <span className="form-field-label">Specifications</span>
          <ul className="candidate-client-request__equipment-summary-list">
            {specLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const PIPELINE_STAGES = [
  { id: "inbox", label: "Inbox" },
  { id: "first", label: "First Interview" },
  { id: "internal_review", label: "Internal Review" },
  { id: "client_review", label: "Client Review" },
  { id: "client_interview", label: "Client Interview" },
  { id: "reviewing", label: "Reviewing" },
  { id: "offered", label: "Offered" },
  { id: "hired", label: "Hired" },
] as const;

type RejectionReasonGroup = "rejected_by_us" | "rejected_by_candidate";

type RejectionReasonOption = {
  value: string;
  label: string;
  group: RejectionReasonGroup;
};

const REJECTION_REASONS: RejectionReasonOption[] = [
  { value: "not_a_fit", label: "Not a fit", group: "rejected_by_us" },
  {
    value: "not_a_cultural_fit",
    label: "Not a cultural fit",
    group: "rejected_by_us",
  },
  {
    value: "lacking_desired_qualifications",
    label: "Lacking desired qualifications",
    group: "rejected_by_us",
  },
  {
    value: "lacking_relevant_experience",
    label: "Lacking relevant experience",
    group: "rejected_by_us",
  },
  {
    value: "lacking_desired_communication_skills",
    label: "Lacking desired communication skills",
    group: "rejected_by_us",
  },
  {
    value: "salary_benefits_recruiter",
    label: "Salary & Benefits",
    group: "rejected_by_us",
  },
  {
    value: "more_qualified_candidate_selected",
    label: "More qualified candidate selected",
    group: "rejected_by_us",
  },
  {
    value: "position_on_hold",
    label: "Position is on hold",
    group: "rejected_by_us",
  },
  { value: "location", label: "Location", group: "rejected_by_us" },
  { value: "unresponsive", label: "Unresponsive", group: "rejected_by_us" },
  { value: "other_recruiter", label: "Other reasons", group: "rejected_by_us" },
  {
    value: "role_not_a_fit",
    label: "Role not a fit",
    group: "rejected_by_candidate",
  },
  {
    value: "took_another_job",
    label: "Took another job",
    group: "rejected_by_candidate",
  },
  {
    value: "salary_benefits_candidate",
    label: "Salary & Benefits",
    group: "rejected_by_candidate",
  },
  {
    value: "personal_reasons",
    label: "Personal reasons",
    group: "rejected_by_candidate",
  },
  {
    value: "cultural_fit",
    label: "Cultural fit",
    group: "rejected_by_candidate",
  },
  {
    value: "commute_location",
    label: "Commute & location",
    group: "rejected_by_candidate",
  },
  {
    value: "staying_at_current_company",
    label: "Staying at current company",
    group: "rejected_by_candidate",
  },
  {
    value: "slow_recruitment_process",
    label: "Slow recruitment process",
    group: "rejected_by_candidate",
  },
  {
    value: "not_interested",
    label: "Not interested in the first place",
    group: "rejected_by_candidate",
  },
  {
    value: "other_candidate",
    label: "Other reasons",
    group: "rejected_by_candidate",
  },
];

function buildDefaultRejectEmail(args: {
  firstName: string;
  jobTitle: string;
  companyName: string;
}): string {
  const company = args.companyName.trim() || "our team";
  return `Hi ${args.firstName},

Thank you for your interest in the ${args.jobTitle} role and for the time you invested in the application process.

We have decided to move forward with other candidates whose qualifications more closely match our current needs.

We appreciate your interest in ${company} and wish you the best in your job search.`;
}

function formatScheduledEmailTime(localValue: string): string {
  const raw = localValue.trim();
  if (!raw) return "";
  const [datePart, timePart = ""] = raw.split("T");
  const hhmm = timePart.slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !/^\d{2}:\d{2}$/.test(hhmm)) {
    return "";
  }
  return `${datePart} ${hhmm}`;
}

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "evaluation", label: "Evaluation", icon: ClipboardList },
  { id: "interview-questions", label: "Interview Questions", icon: MessageSquare },
  { id: "messages", label: "Messages", icon: Send },
  { id: "comments", label: "Comments", icon: MessageCircle },
  { id: "resume", label: "Resume", icon: ScrollText },
  { id: "interview-request", label: "Client Request", icon: FileText },
  { id: "review-outcome", label: "Review outcome", icon: FileCheck },
];

const MESSAGE_TEMPLATES: Array<{
  id: string;
  label: string;
  subject: (args: { jobTitle: string }) => string;
  body: (args: { name: string; jobTitle: string }) => string;
}> = [
  {
    id: "screening",
    label: "Screening call",
    subject: ({ jobTitle }) => `Quick screening call for ${jobTitle}`,
    body: ({ name, jobTitle }) =>
      `Hi ${name},\n\nThanks for your interest in the ${jobTitle} role. Would you be open to a quick 15–20 minute call this week?\n\nBest,\n`,
  },
  {
    id: "interview",
    label: "Interview invite",
    subject: ({ jobTitle }) => `Interview invitation: ${jobTitle}`,
    body: ({ name, jobTitle }) =>
      `Hi ${name},\n\nWe’d love to invite you to the next interview step for the ${jobTitle} role.\n\nWhat times work for you in the next few days?\n\nBest,\n`,
  },
  {
    id: "followup",
    label: "Follow up",
    subject: ({ jobTitle }) => `Following up: ${jobTitle}`,
    body: ({ name, jobTitle }) =>
      `Hi ${name},\n\nJust checking in on the ${jobTitle} role — let me know if you’re still interested and happy to share a few time slots.\n\nBest,\n`,
  },
];

const DEFAULT_PREP_SHEET_EMAIL_BODY =
  "Hi,\n\nPlease find your prep sheet attached.";

type EmailLog = {
  id: number;
  candidate_id: number;
  sent_to: string;
  subject: string;
  body: string;
  source: string;
  status: string;
  error: string | null;
  sent_by_user_id: string | null;
  sent_by_name: string | null;
  offer_letter_url?: string | null;
  attachment_preview_urls?: string[] | null;
  created_at: string;
  attachments?: Array<{
    gcs_url?: string | null;
    object_path?: string | null;
    filename?: string | null;
    content_type?: string | null;
  }> | null;
};

type EmailLogAttachment = {
  href: string;
  filename: string;
};

function attachmentFilenameFromUrl(
  url: string,
  fallback = "attachment",
): string {
  try {
    const pathname = decodeURIComponent(new URL(url).pathname);
    const segment = pathname.split("/").pop() ?? fallback;
    const cleaned = segment.replace(/^[a-f0-9]{32}_/i, "");
    return cleaned || fallback;
  } catch {
    return fallback;
  }
}

function emailLogAttachments(log: EmailLog): EmailLogAttachment[] {
  const items: EmailLogAttachment[] = [];

  if (Array.isArray(log.attachments)) {
    for (const attachment of log.attachments) {
      const href = (attachment?.gcs_url ?? "").trim();
      if (!href) continue;
      const filename =
        (attachment?.filename ?? "").trim() ||
        attachmentFilenameFromUrl(href);
      items.push({ href, filename });
    }
  }

  if (Array.isArray(log.attachment_preview_urls)) {
    for (const url of log.attachment_preview_urls) {
      const href = (url ?? "").trim();
      if (!href) continue;
      items.push({ href, filename: attachmentFilenameFromUrl(href) });
    }
  }

  const offerUrl = (log.offer_letter_url ?? "").trim();
  if (offerUrl) {
    items.push({
      href: offerUrl,
      filename: attachmentFilenameFromUrl(offerUrl, "Offer letter"),
    });
  }

  return items;
}

function PrepSheetPromptField({
  label,
  description,
  value,
  loading,
  readOnly = false,
  editable = false,
  disabled = false,
  onChange,
}: {
  label: string;
  description?: string;
  value: string;
  loading: boolean;
  readOnly?: boolean;
  editable?: boolean;
  disabled?: boolean;
  onChange?: (value: string) => void;
}) {
  return (
    <div
      className={cn(
        "prep-sheet-modal__field",
        editable && "prep-sheet-modal__field--editable",
      )}
    >
      <div className="prep-sheet-modal__field-head">
        <span className="prep-sheet-modal__field-label">{label}</span>
        {description ? (
          <p className="prep-sheet-modal__field-desc">{description}</p>
        ) : null}
      </div>
      {loading ? (
        <div
          className="prep-sheet-modal__textarea prep-sheet-modal__textarea--skeleton"
          aria-hidden
        >
          <span />
          <span />
          <span />
        </div>
      ) : (
        <textarea
          readOnly={readOnly}
          className={cn(
            "prep-sheet-modal__textarea",
            readOnly && "prep-sheet-modal__textarea--readonly",
          )}
          value={value}
          onChange={
            onChange ? (e) => onChange(e.target.value) : undefined
          }
          disabled={disabled}
          rows={5}
          placeholder={
            readOnly ? undefined : `Edit ${label.toLowerCase()}…`
          }
        />
      )}
    </div>
  );
}

type CandidateSavedComment = {
  comment_id?: string;
  comment?: string;
  user_uuid?: string;
  created_at?: string;
  updated_at?: string;
  comment_type?: string;
  commenter_name?: string;
  attachments?: Array<{
    gcs_url: string;
    signed_url?: string;
    filename?: string;
    content_type?: string;
  }>;
};

type CommentType = "public" | "internal";

function normalizeCommentType(raw: string | undefined): CommentType {
  const t = (raw ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (t === "internal" || t === "private") return "internal";
  return "public";
}

function formatCommentTypeLabel(type: CommentType): string {
  return type === "internal" ? "Internal" : "Public";
}

const COMMENT_ATTACHMENT_ALLOWED_EXT = new Set([
  "pdf",
  "docx",
  "txt",
  "png",
  "jpeg",
  "jpg",
]);

function validateCandidateCommentAttachment(file: File): string | null {
  const name = (file?.name ?? "").trim();
  const ext = name.includes(".") ? name.split(".").pop()?.toLowerCase() : "";
  if (!ext || !COMMENT_ATTACHMENT_ALLOWED_EXT.has(ext)) {
    return "Unsupported attachment type. Allowed: pdf, docx, txt, png, jpeg, jpg.";
  }
  return null;
}

function commentAttachmentHref(att: {
  gcs_url: string;
  signed_url?: string;
}): string {
  return (att.signed_url ?? "").trim() || att.gcs_url;
}

function isImageAttachment(att: { content_type?: string; gcs_url: string }): boolean {
  const ct = (att.content_type ?? "").toLowerCase().trim();
  if (ct.startsWith("image/")) return true;
  const url = att.gcs_url.toLowerCase();
  return url.endsWith(".png") || url.endsWith(".jpg") || url.endsWith(".jpeg");
}

function attachmentBasename(url: string): string {
  const raw = (url ?? "").trim();
  if (!raw) return "";
  const noQuery = raw.split("?")[0] ?? raw;
  const parts = noQuery.split("/");
  return (parts[parts.length - 1] ?? "").trim();
}

function commentAttachmentDisplayName(att: {
  gcs_url: string;
  filename?: string;
}): string {
  const fromApi = (att.filename ?? "").trim();
  if (fromApi) return fromApi;
  const base = attachmentBasename(att.gcs_url);
  return base || "Attachment";
}

function stripHtmlToText(html: string): string {
  const raw = html.trim();
  if (!raw) return "";
  if (typeof document !== "undefined") {
    const el = document.createElement("div");
    el.innerHTML = raw;
    return (el.textContent ?? "").replace(/\u00a0/g, " ").trim();
  }
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function hasCommentHtmlContent(html: string): boolean {
  return stripHtmlToText(html).length > 0;
}

function looksLikeCommentHtml(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text.trim());
}

type CandidatePersonalPayload = {
  name: string;
  email: string;
  phone: string;
  linkedin: string;
  address: string;
  seniority: string;
  salary_expectation: string;
  language: Array<{ lang: string; style: string | null }>;
  rating: string;
  generate_IQ: boolean;
  bill_rate: string;
};

type CandidatePersonalDraft = Omit<CandidatePersonalPayload, "generate_IQ">;

export type PendingPersonalSaveUpdates = CandidatePersonalDraft;

type Props = {
  jobTitle: string;
  companyName?: string;
  jobDescription?: string;
  jobId?: string;
  candidateId?: number;
  candidate?: ExtractedCandidateData;
  comments?: CandidateCommentEntry[] | null;
  candidatesComments?: CandidateSavedComment[] | null;
  resumeFileName?: string;
  stage?: string;
  /** Show loading state while fetching candidate details */
  loading?: boolean;
  /** Persist edited candidate + resume (Add candidates flow) */
  candidateDataSave?: {
    show: boolean;
    loading: boolean;
    error: string | null;
    onSave: () => void;
  };
  profileImageUrl?: string;
  companyLogoUrl?: string;
  showRightPanel?: boolean;
  initialTab?: TabId;
  initialRequestAction?: {
    requestType?: "interview_request" | "send_offer" | "offer";
    scheduledInterviewAt?: string;
  };
  candidateSource?: string;
  stageTimeLabel?: string;
  onResumeUpdated?: (resumeUrl: string) => void;
  onEvaluationUpdated?: (evaluationHtml: string) => void;
  onInterviewQuestionsUpdated?: (interviewQuestions: unknown) => void;
  /** Called after a successful `/candidates/:id/personal` save so parent can refetch candidate */
  onPersonalSaved?: () => void | Promise<void>;
  /** Navigate away after admin removes candidate from job */
  onDeletedFromJob?: () => void;
  /** Read-only public magic-link view (no auth / no edits) */
  publicView?: boolean;
  /** Admin/recruiter public URL from GET /candidates/{id} */
  publicShareUrl?: string | null;
  publicShareActive?: boolean;
  onPublicShareUpdated?: (next: {
    public_share_url: string | null;
    public_share_active: boolean;
  }) => void;
  /** Update local add-candidate draft when personal details change before final save */
  pendingPersonalSave?: {
    onSave: (
      updates: PendingPersonalSaveUpdates,
      options?: { generate_IQ: boolean },
    ) => void;
    /** Keep create-flow draft rating in sync while editing stars */
    onRatingChange?: (rating: string) => void;
    /** Persist generate_IQ choice from the rating-change modal */
    onGenerateIqChoice?: (generateIq: boolean) => void;
  };
};

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function formatCandidateSourceLabel(source: string | undefined): string | null {
  const raw = (source ?? "").trim();
  if (!raw) return null;
  const normalized = raw.toLowerCase();
  if (normalized === "agent") return "Agent";
  if (normalized === "manual") return "Manual";
  return raw
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function CandidateProfilePanel({
  jobTitle,
  companyName,
  jobDescription = "",
  jobId,
  candidateId,
  candidate: propCandidate,
  comments = null,
  candidatesComments = null,
  resumeFileName,
  stage = "inbox",
  loading = false,
  candidateDataSave,
  profileImageUrl,
  companyLogoUrl,
  showRightPanel = true,
  initialTab,
  initialRequestAction,
  candidateSource,
  stageTimeLabel,
  onResumeUpdated,
  onEvaluationUpdated,
  onInterviewQuestionsUpdated,
  onPersonalSaved,
  pendingPersonalSave,
  onDeletedFromJob,
  publicView = false,
  publicShareUrl = null,
  publicShareActive = false,
  onPublicShareUpdated,
}: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    expired: linkedinCookieExpired,
    message: linkedinCookieMessage,
    loading: linkedinCookieChecking,
    ensureChecked: ensureLinkedInCookieChecked,
  } = useLinkedInCookie();
  const { theme } = useTheme();
  const offerLogoVariant: BrandLogoVariant =
    theme === "light" ? "light" : "dark";
  const isCompanyScopedUser =
    !publicView &&
    user?.role != null &&
    isCompanyScopedRole(user.role as UserRole);
  /** Public share + company viewers: view-only (no upload / generate / edit). */
  const isReadOnlyViewer = publicView || isCompanyScopedUser;
  const canRequestInterview =
    !publicView &&
    (user?.role === "company" || user?.role === "company_member");
  const canChooseCommentType =
    !publicView && (user?.role === "admin" || user?.role === "recruiter");
  const canUpdateResume =
    !publicView &&
    (user?.role === "admin" || user?.role === "recruiter") &&
    candidateId != null;
  const canUpdateEvaluation =
    !publicView &&
    (user?.role === "admin" || user?.role === "recruiter") &&
    candidateId != null;
  const shouldShowCommentsOnlyPanel =
    !publicView && !showRightPanel && isCompanyScopedUser;
  const hasRightPanel =
    showRightPanel || shouldShowCommentsOnlyPanel || publicView;
  const showCandidateAside =
    publicView || !shouldShowCommentsOnlyPanel || isCompanyScopedUser;
  const visibleTabs = useMemo(
    () => {
      if (publicView) {
        const publicTabOrder: TabId[] = [
          "evaluation",
          "comments",
          "review-outcome",
          "resume",
        ];
        const allowed = new Set(publicTabOrder);
        const byId = new Map(
          TABS.filter((tab) => allowed.has(tab.id)).map((tab) => [tab.id, tab]),
        );
        return publicTabOrder
          .map((id) => byId.get(id))
          .filter((tab): tab is (typeof TABS)[number] => tab != null);
      }
      if (shouldShowCommentsOnlyPanel) {
        const companyTabOrder: TabId[] = [
          "review-outcome",
          "comments",
          "resume",
          "interview-request",
        ];
        const allowed = new Set(companyTabOrder);
        const byId = new Map(
          TABS.filter((tab) => allowed.has(tab.id)).map((tab) => [tab.id, tab]),
        );
        return companyTabOrder
          .map((id) => byId.get(id))
          .filter((tab): tab is (typeof TABS)[number] => tab != null);
      }
      if (canRequestInterview) return TABS;
      return TABS.filter((tab) => tab.id !== "interview-request");
    },
    [canRequestInterview, publicView, shouldShowCommentsOnlyPanel],
  );
  const defaultTab =
    initialTab ??
    (shouldShowCommentsOnlyPanel ? "review-outcome" : "evaluation");
  const [activeTab, setActiveTab] = useState<TabId>(defaultTab);
  const [localStage, setLocalStage] = useState(() =>
    normalizePipelineStageId(stage),
  );
  const [localApplicationStatus, setLocalApplicationStatus] = useState(
    "in_consideration",
  );
  const [stageUpdating, setStageUpdating] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [detailsEditing, setDetailsEditing] = useState(false);
  const [personalDraft, setPersonalDraft] = useState<CandidatePersonalDraft>({
    name: "",
    email: "",
    phone: "",
    linkedin: "",
    address: "",
    seniority: "",
    salary_expectation: "",
    language: [],
    rating: "0",
    bill_rate: "",
  });
  const [personalBaselineRating, setPersonalBaselineRating] = useState("0");
  const [personalSaveLoading, setPersonalSaveLoading] = useState(false);
  const [personalSaveError, setPersonalSaveError] = useState<string | null>(null);
  const [generateIqModalOpen, setGenerateIqModalOpen] = useState(false);
  const [pendingGenerateIq, setPendingGenerateIq] = useState<boolean | null>(null);
  const [personalOverrides, setPersonalOverrides] = useState<
    Partial<Pick<ExtractedCandidateData, "name" | "email" | "phone" | "linkedIn" | "address" | "seniority" | "salaryExpectation" | "language" | "ratingDisplay" | "billRate">>
  >({});
  const [messageBody, setMessageBody] = useState("");
  const [messageChannel, setMessageChannel] = useState<"email" | "linkedin">(
    "email",
  );
  const [emailSendLoading, setEmailSendLoading] = useState(false);
  const [emailSendError, setEmailSendError] = useState<string | null>(null);
  const [emailSendSuccess, setEmailSendSuccess] = useState(false);
  const [linkedinSendNotice, setLinkedinSendNotice] = useState<string | null>(
    null,
  );
  const [cookieExpiredModalOpen, setCookieExpiredModalOpen] = useState(false);
  const [sendPrepSheetModalOpen, setSendPrepSheetModalOpen] = useState(false);
  const [sendPrepSheetError, setSendPrepSheetError] = useState<string | null>(
    null,
  );
  const [selectedPrepSheetForMessage, setSelectedPrepSheetForMessage] =
    useState<PrepSheetResponse | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentType, setCommentType] = useState<CommentType>("public");
  const [commentSendLoading, setCommentSendLoading] = useState(false);
  const [commentSendError, setCommentSendError] = useState<string | null>(null);
  const [commentSendSuccess, setCommentSendSuccess] = useState(false);
  const [expandedCommentIds, setExpandedCommentIds] = useState<Record<string, boolean>>(
    {},
  );
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [editingCommentType, setEditingCommentType] = useState<CommentType>("public");
  const [commentEditLoading, setCommentEditLoading] = useState(false);
  const [commentEditError, setCommentEditError] = useState<string | null>(null);
  const [deleteCommentModalOpen, setDeleteCommentModalOpen] = useState(false);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<{
    candidateId: number;
    commentId: string;
    preview: string;
  } | null>(null);
  const [clientRequestType, setClientRequestType] =
    useState<ClientRequestType>("interview_request");
  const [interviewSlots, setInterviewSlots] = useState<string[]>([]);
  const [interviewRequestDescription, setInterviewRequestDescription] = useState("");
  const [clientOfferStartDate, setClientOfferStartDate] = useState("");
  const [offerProvideEquipment, setOfferProvideEquipment] = useState(false);
  const [offerJobEquipment, setOfferJobEquipment] = useState<string[]>([]);
  const [offerDescriptionSpecs, setOfferDescriptionSpecs] = useState("");
  const [offerEquipmentModalOpen, setOfferEquipmentModalOpen] = useState(false);
  const [offerEquipmentModalError, setOfferEquipmentModalError] = useState<string | null>(
    null,
  );
  const [offerEquipmentDraft, setOfferEquipmentDraft] = useState<{
    jobEquipment: string[];
    descriptionSpecs: string;
  }>({ jobEquipment: [], descriptionSpecs: "" });
  const [offerEquipmentSaved, setOfferEquipmentSaved] = useState(false);
  const [interviewRequestLoading, setInterviewRequestLoading] = useState(false);
  const [interviewRequestError, setInterviewRequestError] = useState<string | null>(
    null,
  );
  const [interviewRequestSuccess, setInterviewRequestSuccess] = useState(false);
  const [localCandidateComments, setLocalCandidateComments] = useState<
    CandidateSavedComment[]
  >([]);
  const commentAttachmentInputRef = useRef<HTMLInputElement>(null);
  const [commentAttachments, setCommentAttachments] = useState<File[]>([]);
  const emailAttachmentInputRef = useRef<HTMLInputElement>(null);
  const [emailAttachments, setEmailAttachments] = useState<File[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (visibleTabs.some((tab) => tab.id === activeTab)) return;
    setActiveTab(visibleTabs[0]?.id ?? "comments");
  }, [activeTab, visibleTabs]);
  useEffect(() => {
    if (!initialTab) return;
    if (!visibleTabs.some((tab) => tab.id === initialTab)) return;
    setActiveTab(initialTab);
  }, [initialTab, visibleTabs]);
  useEffect(() => {
    setLocalStage(normalizePipelineStageId(stage));
  }, [stage]);
  useEffect(() => {
    setLocalApplicationStatus(
      normalizeApplicationStatus(propCandidate?.applicationStatus),
    );
  }, [propCandidate?.applicationStatus]);
  const [localRejectionReason, setLocalRejectionReason] = useState<string>("");
  const [localRejectedAt, setLocalRejectedAt] = useState<string>("");
  useEffect(() => {
    setLocalRejectionReason(propCandidate?.rejectionReason?.trim() || "");
    setLocalRejectedAt(propCandidate?.rejectedAt?.trim() || "");
  }, [propCandidate?.rejectionReason, propCandidate?.rejectedAt]);
  const [sendOfferModalOpen, setSendOfferModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECTION_REASONS[0].value);
  const [rejectClientReason, setRejectClientReason] = useState("");
  const [rejectJobNote, setRejectJobNote] = useState("");
  const [rejectMessageEnabled, setRejectMessageEnabled] = useState(false);
  const [rejectEmailSubject, setRejectEmailSubject] = useState(
    "Thank you for your job application!",
  );
  const [rejectEmailBody, setRejectEmailBody] = useState("");
  const [rejectEmailTiming, setRejectEmailTiming] = useState<"now" | "scheduled">(
    "now",
  );
  const [rejectScheduledLocalTime, setRejectScheduledLocalTime] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [applicationStatusUpdating, setApplicationStatusUpdating] =
    useState(false);
  const [applicationStatusError, setApplicationStatusError] = useState<
    string | null
  >(null);
  const [prepSheetModalOpen, setPrepSheetModalOpen] = useState(false);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [emailLogsLoading, setEmailLogsLoading] = useState(false);
  const [emailLogsError, setEmailLogsError] = useState<string | null>(null);
  const [linkedinMessages, setLinkedinMessages] = useState<
    LinkedInOutreachMessage[]
  >([]);
  const [linkedinMessagesLoading, setLinkedinMessagesLoading] = useState(false);
  const [linkedinMessagesError, setLinkedinMessagesError] = useState<
    string | null
  >(null);
  const [prepSheets, setPrepSheets] = useState<PrepSheetResponse[]>([]);
  const [prepSheetLoading, setPrepSheetLoading] = useState(false);
  const [prepSheetError, setPrepSheetError] = useState<string | null>(null);
  const [prepSheetSending, setPrepSheetSending] = useState(false);
  const [prepSheetSendError, setPrepSheetSendError] = useState<string | null>(
    null,
  );
  const [prepSheetSendSuccess, setPrepSheetSendSuccess] = useState(false);
  const [prepSheetInterviewerType, setPrepSheetInterviewerType] =
    useState("Technical");
  const [prepSheetPromptLoading, setPrepSheetPromptLoading] = useState(false);
  const [prepSheetInitialPrompt, setPrepSheetInitialPrompt] = useState("");
  const [prepSheetTaskPrompt, setPrepSheetTaskPrompt] = useState("");
  const lastAutoActionKeyRef = useRef<string | null>(null);
  const messagesThreadRef = useRef<HTMLDivElement>(null);
  const transcriptSectionRef = useRef<HTMLDivElement>(null);
  const [transcript, setTranscript] = useState("");
  const [transcriptUploadTab, setTranscriptUploadTab] = useState<"file" | "video">(
    "file",
  );
  const [transcriptionReviewResult, setTranscriptionReviewResult] = useState<{
    rating: number;
    content: string;
    questionReviews?: TranscriptionQuestionReview[];
  } | null>(null);
  const [transcriptSectionHighlight, setTranscriptSectionHighlight] =
    useState(false);
  const [transcriptionReviewLoading, setTranscriptionReviewLoading] =
    useState(false);
  const [reviewOutcomeEditing, setReviewOutcomeEditing] = useState(false);
  const [reviewOutcomeDraftRating, setReviewOutcomeDraftRating] = useState(0);
  const [reviewOutcomeDraftHtml, setReviewOutcomeDraftHtml] = useState("");
  const [reviewOutcomeSaveLoading, setReviewOutcomeSaveLoading] = useState(false);
  const [reviewOutcomeSaveError, setReviewOutcomeSaveError] = useState<
    string | null
  >(null);
  const [localReviewOutcome, setLocalReviewOutcome] = useState<{
    rating: number;
    html: string;
  } | null>(null);
  const [transcriptUploadError, setTranscriptUploadError] = useState<
    string | null
  >(null);
  const [recordingUploading, setRecordingUploading] = useState(false);
  const [recordingUploadError, setRecordingUploadError] = useState<
    string | null
  >(null);
  const [candidateVideos, setCandidateVideos] = useState<CandidateVideoItem[]>(
    [],
  );
  const [candidateVideosLoading, setCandidateVideosLoading] = useState(false);
  const [candidateVideoUploadError, setCandidateVideoUploadError] = useState<
    string | null
  >(null);
  const [candidateVideoDeleteError, setCandidateVideoDeleteError] = useState<
    string | null
  >(null);
  const [deletingVideoId, setDeletingVideoId] = useState<number | null>(null);
  const [recordingFileName, setRecordingFileName] = useState<string | null>(
    null,
  );
  const [uploadedTranscriptFiles, setUploadedTranscriptFiles] = useState<File[]>(
    [],
  );
  const [driveImportOpen, setDriveImportOpen] = useState(false);
  const driveVideoImportsRef = useRef(0);
  const transcriptContentTab = isReadOnlyViewer ? "video" : transcriptUploadTab;

  useEffect(() => {
    if (propCandidate?.transcript != null) {
      setTranscript(propCandidate.transcript);
    }
  }, [propCandidate?.transcript]);

  useEffect(() => {
    setReviewOutcomeEditing(false);
    setLocalReviewOutcome(null);
    setReviewOutcomeSaveError(null);
    setTranscriptionReviewResult(null);
  }, [candidateId]);

  useEffect(() => {
    setCandidateVideos(propCandidate?.videos ?? []);
  }, [propCandidate?.videos]);

  useEffect(() => {
    if (publicView || candidateId == null) return;
    let cancelled = false;
    const run = async () => {
      setCandidateVideosLoading(true);
      try {
        const videos = await apiJson<CandidateVideoItem[]>(
          `/candidates/${candidateId}/videos`,
        );
        if (!cancelled) {
          setCandidateVideos(Array.isArray(videos) ? videos : []);
        }
      } catch {
        if (!cancelled) {
          // Keep any videos already available in candidate payload.
        }
      } finally {
        if (!cancelled) setCandidateVideosLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [candidateId, publicView]);

  useEffect(() => {
    if (!emailSendSuccess) return;
    const t = window.setTimeout(() => setEmailSendSuccess(false), 3000);
    return () => window.clearTimeout(t);
  }, [emailSendSuccess]);

  const handleTranscriptFileUpload = useCallback(
    async (files: File[]) => {
      setTranscriptUploadError(null);
      if (candidateId == null) {
        setTranscriptUploadError(
          "Candidate ID is required. Extract candidate data first.",
        );
        return;
      }

      const incoming = files.filter(Boolean);
      if (incoming.length === 0) return;

      const merged = await new Promise<File[]>((resolve) => {
        setUploadedTranscriptFiles((prev) => {
          const seen = new Set(
            prev.map((f) => `${f.name}:${f.size}:${f.lastModified}`),
          );
          const next = [...prev];
          for (const f of incoming) {
            const key = `${f.name}:${f.size}:${f.lastModified}`;
            if (seen.has(key)) continue;
            seen.add(key);
            next.push(f);
          }
          resolve(next);
          return next;
        });
      });
      // keep legacy filename display for single file
      setRecordingFileName(
        merged.length === 1 ? merged[0]!.name : `${merged.length} files selected`,
      );
      setTranscriptionReviewResult(null);
      // Only auto-fill transcript text when there is exactly one text file.
      const only = merged.length === 1 ? merged[0]! : null;
      const lowerName = only?.name.toLowerCase() ?? "";
      const isTxt =
        only != null &&
        (lowerName.endsWith(".txt") || only.type === "text/plain");
      if (!isTxt) {
        setTranscript("");
        return;
      }
      try {
        const text = (await only!.text()).trim();
        setTranscript(text);
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to read text file";
        setTranscriptUploadError(msg);
      }
    },
    [candidateId],
  );

  /**
   * Same as uploading the Doc downloaded from Drive as .txt, minus the download.
   * Throws on failure: the Drive import modal shows the reason.
   */
  const importDriveTranscript = useCallback(
    async (transcript: DriveInterviewFile) => {
      setTranscriptUploadError(null);
      const res = await apiJson<{ name: string; text: string }>(
        `/drive-interviews/transcripts/${encodeURIComponent(transcript.id)}/text`,
        { headers: driveHeaders() },
      );
      // Meet names contain dates like 2026/09/28; a slash is not safe in a filename.
      const name = `${res.name.trim().replace(/[\\/]/g, "-")}.txt`;
      // Fixed lastModified so importing the same Doc twice is de-duplicated.
      const file = new File([res.text], name, {
        type: "text/plain",
        lastModified: 0,
      });
      await handleTranscriptFileUpload([file]);
      setTranscriptUploadTab("file");
    },
    [handleTranscriptFileUpload],
  );

  /** A new upload or Drive import clears the previous attempt's video errors. */
  const clearVideoErrors = useCallback(() => {
    setRecordingUploadError(null);
    setCandidateVideoUploadError(null);
    setCandidateVideoDeleteError(null);
  }, []);

  /** Newest first; a video already listed (same id, e.g. a re-imported recording) is replaced. */
  const addCandidateVideo = useCallback((video: CandidateVideoItem) => {
    setCandidateVideos((prev) => [
      video,
      ...prev.filter((v) => video.id == null || v.id !== video.id),
    ]);
  }, []);

  const handleRecordingUpload = useCallback(
    async (file: File) => {
      if (candidateId == null) {
        setRecordingUploadError(null);
        return;
      }
      clearVideoErrors();
      setRecordingFileName(file.name);
      setRecordingUploading(true);
      try {
        if (!user?.id) {
          throw new Error("User is not authenticated.");
        }
        const mimeType = file.type || "application/octet-stream";
        const initRes = await apiJson<InitCandidateVideoUploadResponse>(
          `/candidates/${candidateId}/videos/init-upload`,
          {
            method: "POST",
            body: JSON.stringify({
              filename: file.name,
              mime_type: mimeType,
              size_bytes: file.size,
            }),
          },
        );

        const uploadRes = await fetch(initRes.signed_upload_url, {
          method: "PUT",
          headers: { "Content-Type": mimeType },
          body: file,
        });
        if (!uploadRes.ok) {
          throw new Error("Video upload to storage failed.");
        }

        const completeRes = await apiJson<{ video: CandidateVideoItem }>(
          `/candidates/${candidateId}/videos/complete-upload`,
          {
            method: "POST",
            body: JSON.stringify({
              user_uuid: user.id,
              object_path: initRes.object_path,
              filename: file.name,
              mime_type: mimeType,
              size_bytes: file.size,
            }),
          },
        );
        if (completeRes?.video) {
          addCandidateVideo(completeRes.video);
        }
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to upload recording";
        setRecordingUploadError(msg);
        setCandidateVideoUploadError(msg);
      } finally {
        setRecordingUploading(false);
      }
    },
    [candidateId, user?.id, clearVideoErrors, addCandidateVideo],
  );

  /**
   * Same end state as handleRecordingUpload, but the server copies the file Drive -> storage.
   * Throws on failure: the Drive import modal shows the reason.
   */
  const importDriveVideo = useCallback(
    async (video: DriveInterviewFile) => {
      if (candidateId == null) {
        throw new Error("Candidate ID is required. Extract candidate data first.");
      }
      if (!user?.id) {
        throw new Error("User is not authenticated.");
      }
      clearVideoErrors();
      // Several recordings can copy at once; manual upload stays blocked until the last ends.
      driveVideoImportsRef.current += 1;
      setRecordingUploading(true);
      try {
        const res = await apiJson<{ video: CandidateVideoItem }>(
          `/candidates/${candidateId}/videos/import-from-drive`,
          {
            method: "POST",
            headers: driveHeaders(),
            body: JSON.stringify({ user_uuid: user.id, file_id: video.id }),
          },
        );
        if (res?.video) {
          addCandidateVideo(res.video);
        }
      } finally {
        driveVideoImportsRef.current -= 1;
        if (driveVideoImportsRef.current === 0) setRecordingUploading(false);
      }
    },
    [candidateId, user?.id, clearVideoErrors, addCandidateVideo],
  );

  const handleDeleteCandidateVideo = useCallback(
    async (videoId: number) => {
      if (candidateId == null) return;
      setCandidateVideoDeleteError(null);
      setDeletingVideoId(videoId);
      try {
        await apiJson<{ deleted?: boolean }>(
          `/candidates/${candidateId}/videos/${videoId}`,
          { method: "DELETE" },
        );
        setCandidateVideos((prev) => prev.filter((video) => video.id !== videoId));
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to delete video";
        setCandidateVideoDeleteError(msg);
      } finally {
        setDeletingVideoId(null);
      }
    },
    [candidateId],
  );

  const handleJumpToTranscript = useCallback(() => {
    setTranscriptUploadTab("file");
    requestAnimationFrame(() => {
      transcriptSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      setTranscriptSectionHighlight(true);
      window.setTimeout(() => setTranscriptSectionHighlight(false), 2600);
    });
  }, []);

  const handleGenerateOutcome = useCallback(async () => {
    if (candidateId == null) {
      setTranscriptionReviewResult(null);
      return;
    }
    if (!transcript.trim() && uploadedTranscriptFiles.length === 0) {
      setTranscriptUploadError(
        "Upload a file or provide transcript text before generating outcome.",
      );
      return;
    }
    setTranscriptionReviewLoading(true);
    setTranscriptUploadError(null);
    try {
      const formData = new FormData();
      formData.append("candidate_id", String(candidateId));
      formData.append("job_title", jobTitle);
      if (jobDescription?.trim()) {
        formData.append("job_description", jobDescription.trim());
      }
      if (transcript.trim()) {
        formData.append("transcript", transcript.trim());
      }
      if (uploadedTranscriptFiles.length > 0) {
        for (const f of uploadedTranscriptFiles) {
          formData.append("files", f);
        }
      }

      const res = await apiFormData<{
        rating?: number | string;
        content?: string;
        transcript?: string;
        question_reviews?: unknown;
      }>("/candidates/transcription-review", formData);
      const ratingNum =
        typeof res?.rating === "number"
          ? res.rating
          : typeof res?.rating === "string"
            ? Number.parseFloat(res.rating)
            : Number.NaN;
      const questionReviews = normalizeQuestionReviews(res?.question_reviews);
      setTranscriptionReviewResult({
        rating: Number.isFinite(ratingNum) ? ratingNum : 0,
        content: typeof res?.content === "string" ? res.content : "",
        ...(questionReviews.length > 0 ? { questionReviews } : {}),
      });
      if (typeof res?.transcript === "string" && res.transcript.trim()) {
        setTranscript(res.transcript.trim());
      }
      try {
        const params = new URLSearchParams();
        if (user?.id) params.set("user_uuid", user.id);
        const suffix = params.toString() ? `?${params.toString()}` : "";
        const latest = await apiJson<{ transcript?: string }>(
          `/candidates/${candidateId}${suffix}`,
        );
        if (latest?.transcript?.trim()) {
          setTranscript(latest.transcript.trim());
        }
      } catch {
        // Outcome is successful even if candidate refresh fails.
      }
      if (onPersonalSaved) {
        try {
          await onPersonalSaved();
          setPersonalOverrides({});
        } catch {
          // Non-critical; local state already reflects the new rating.
        }
      }
      setActiveTab("review-outcome");
    } catch {
      setTranscriptionReviewResult(null);
    } finally {
      setTranscriptionReviewLoading(false);
    }
  }, [
    candidateId,
    jobTitle,
    jobDescription,
    transcript,
    uploadedTranscriptFiles,
    user?.id,
    onPersonalSaved,
  ]);

  const candidate: ExtractedCandidateData = propCandidate ?? {
    name: "",
    email: "",
    phone: "",
    linkedIn: "",
    address: "",
    tags: [],
    summary: [],
  };

  const resolvedJobIdNum = useMemo(() => {
    if (candidate.jobId != null && Number.isFinite(candidate.jobId)) {
      return candidate.jobId;
    }
    if (jobId?.trim()) {
      const parsed = Number.parseInt(jobId, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }, [candidate.jobId, jobId]);

  const displayCandidate: ExtractedCandidateData = useMemo(
    () => ({
      ...candidate,
      name: personalOverrides.name ?? candidate.name,
      email: personalOverrides.email ?? candidate.email,
      phone: personalOverrides.phone ?? candidate.phone,
      linkedIn: personalOverrides.linkedIn ?? candidate.linkedIn,
      address: personalOverrides.address ?? candidate.address,
      seniority: personalOverrides.seniority ?? candidate.seniority,
      salaryExpectation:
        personalOverrides.salaryExpectation ?? candidate.salaryExpectation,
      language: personalOverrides.language ?? candidate.language,
      ratingDisplay: personalOverrides.ratingDisplay ?? candidate.ratingDisplay,
      billRate: personalOverrides.billRate ?? candidate.billRate,
    }),
    [candidate, personalOverrides],
  );

  const evalData = candidate.evaluation;
  const _transcriptRatingLive =
    (localReviewOutcome?.rating ?? transcriptionReviewResult?.rating ?? undefined);
  const displayRating =
    displayCandidate.ratingDisplay ??
    (_transcriptRatingLive != null && _transcriptRatingLive > 0 ? _transcriptRatingLive : undefined) ??
    displayCandidate.transcriptReviewRating ??
    (typeof evalData?.rating === "number" ? evalData.rating : 0);
  const displayJobTitle = displayCandidate.jobTitle ?? jobTitle;
  const canOpenAppliedJobOnKanban =
    !publicView &&
    resolvedJobIdNum != null &&
    Number.isFinite(resolvedJobIdNum);
  const openAppliedJobOnKanban = useCallback(() => {
    if (!canOpenAppliedJobOnKanban || resolvedJobIdNum == null) return;
    const jobIdStr = String(resolvedJobIdNum);
    navigate(
      {
        pathname: "/candidates",
        search: `?jobId=${encodeURIComponent(jobIdStr)}`,
      },
      {
        state: {
          kanbanJob: {
            job_id: jobIdStr,
            job_title: displayJobTitle || "Job",
            client: companyName ?? "",
            job_description: jobDescription || undefined,
            company_logo_url: companyLogoUrl || undefined,
          },
        },
      },
    );
  }, [
    canOpenAppliedJobOnKanban,
    companyLogoUrl,
    companyName,
    displayJobTitle,
    jobDescription,
    navigate,
    resolvedJobIdNum,
  ]);
  const canUpdateApplicationStatus =
    !publicView &&
    candidateId != null &&
    (user?.role === "admin" || user?.role === "recruiter");
  const showDeleteFromJob =
    !publicView &&
    user?.role === "admin" &&
    candidateId != null &&
    resolvedJobIdNum != null;
  const showShareCandidate =
    !publicView &&
    candidateId != null &&
    canManageCandidateShare(user?.role);
  const applicationStatusLabel = formatApplicationStatusLabel(
    localApplicationStatus,
  );
  const applicationStatusSelectValue = isTerminalApplicationStatus(
    localApplicationStatus,
  )
    ? "rejected"
    : localApplicationStatus;
  const applicationStatusSelectOptions = useMemo(() => {
    const known = new Set(
      APPLICATION_STATUS_OPTIONS.map((o) => o.value as string),
    );
    // Terminal API statuses are represented by the single "Rejected" option.
    if (
      localApplicationStatus &&
      !known.has(localApplicationStatus) &&
      !isTerminalApplicationStatus(localApplicationStatus)
    ) {
      return [
        ...APPLICATION_STATUS_OPTIONS,
        {
          value: localApplicationStatus,
          label: formatApplicationStatusLabel(localApplicationStatus),
        },
      ];
    }
    return APPLICATION_STATUS_OPTIONS;
  }, [localApplicationStatus]);
  const canUpdateStage =
    !publicView && candidateId != null && !isCompanyScopedUser;
  const openRejectModal = useCallback(() => {
    const firstName =
      (displayCandidate.name || "").trim().split(/\s+/)[0] || "there";
    setRejectReason(REJECTION_REASONS[0].value);
    setRejectClientReason("");
    setRejectJobNote("");
    setRejectMessageEnabled(false);
    setRejectEmailSubject("Thank you for your job application!");
    setRejectEmailBody(
      buildDefaultRejectEmail({
        firstName,
        jobTitle: displayJobTitle || "this role",
        companyName: companyName ?? "",
      }),
    );
    setRejectEmailTiming("now");
    setRejectScheduledLocalTime("");
    setRejectError(null);
    setRejectModalOpen(true);
  }, [
    companyName,
    displayCandidate.name,
    displayJobTitle,
  ]);
  const handleRejectCandidate = useCallback(async () => {
    if (!canUpdateApplicationStatus || candidateId == null || !user?.id) return;
    const selectedReason = REJECTION_REASONS.find((r) => r.value === rejectReason);
    if (!selectedReason) return;

    if (!rejectClientReason.trim()) {
      setRejectError("Please add what the client said about this candidate.");
      return;
    }

    const candidateEmail = displayCandidate.email?.trim();
    const emailBody = rejectEmailBody.trim();
    const emailSubject =
      rejectEmailSubject.trim() || "Thank you for your job application!";

    if (rejectMessageEnabled) {
      if (!candidateEmail) {
        setRejectError("Candidate email is missing.");
        return;
      }
      if (!emailBody) {
        setRejectError("Please enter a rejection message.");
        return;
      }
      if (rejectEmailTiming === "scheduled") {
        const raw = rejectScheduledLocalTime.trim();
        if (!raw) {
          setRejectError("Please select a scheduled send time.");
          return;
        }
        if (!formatScheduledEmailTime(raw)) {
          setRejectError("Scheduled send time is invalid.");
          return;
        }
      }
    }

    const applicationStatus =
      selectedReason.group === "rejected_by_us"
        ? "rejected_by_recruiter"
        : "withdrawn_by_candidate";

    setRejectSubmitting(true);
    setRejectError(null);
    try {
      const scheduledEmailTime =
        rejectMessageEnabled && rejectEmailTiming === "scheduled"
          ? formatScheduledEmailTime(rejectScheduledLocalTime)
          : null;

      await apiJson(`/candidates/${candidateId}/application-status`, {
        method: "PATCH",
        body: JSON.stringify({
          application_status: applicationStatus,
          rejection_reason: selectedReason.label,
          rejection_note: rejectMessageEnabled ? emailBody : "",
          ...(scheduledEmailTime ? { scheduled_email_time: scheduledEmailTime } : {}),
          user_uuid: user.id,
          // Logged to candidate_feedback only. Neither reaches the candidate —
          // rejection_note above is the one that does.
          ...(rejectClientReason.trim()
            ? { client_reason: rejectClientReason.trim() }
            : {}),
          ...(rejectJobNote.trim() ? { job_note: rejectJobNote.trim() } : {}),
        }),
      });

      if (
        rejectMessageEnabled &&
        rejectEmailTiming !== "scheduled" &&
        candidateEmail
      ) {
        await sendEmail({
          email: candidateEmail,
          subject: emailSubject,
          body: emailBody,
          candidate_id: candidateId,
          sent_by_user_id: user.id,
        });
        try {
          const res = await apiJson<EmailLog[]>(`/email/logs/${candidateId}`);
          setEmailLogs(Array.isArray(res) ? res : []);
          setEmailLogsError(null);
        } catch {
          // Rejection email sent; history refresh is optional.
        }
      }

      setLocalApplicationStatus(applicationStatus);
      setLocalRejectionReason(selectedReason.label);
      setLocalRejectedAt(new Date().toISOString());
      setRejectModalOpen(false);
    } catch {
      setRejectError(
        rejectMessageEnabled && rejectEmailTiming !== "scheduled"
          ? "Failed to reject candidate or send email. Please try again."
          : "Failed to reject candidate. Please try again.",
      );
    } finally {
      setRejectSubmitting(false);
    }
  }, [
    canUpdateApplicationStatus,
    candidateId,
    displayCandidate.email,
    rejectEmailBody,
    rejectEmailSubject,
    rejectEmailTiming,
    rejectScheduledLocalTime,
    rejectMessageEnabled,
    rejectReason,
    rejectClientReason,
    rejectJobNote,
    user?.id,
  ]);
  const handleApplicationStatusChange = useCallback(
    async (e: React.ChangeEvent<HTMLSelectElement>) => {
      const nextStatus = e.target.value;
      if (!canUpdateApplicationStatus || candidateId == null || !user?.id) {
        return;
      }

      if (nextStatus === "rejected") {
        if (isTerminalApplicationStatus(localApplicationStatus)) return;
        openRejectModal();
        return;
      }

      if (nextStatus === localApplicationStatus) return;

      const prevStatus = localApplicationStatus;
      setLocalApplicationStatus(nextStatus);
      setApplicationStatusUpdating(true);
      setApplicationStatusError(null);
      try {
        await apiJson(`/candidates/${candidateId}/application-status`, {
          method: "PATCH",
          body: JSON.stringify({
            application_status: nextStatus,
            user_uuid: user.id,
          }),
        });
        setLocalRejectionReason("");
        setLocalRejectedAt("");
      } catch (err: unknown) {
        setLocalApplicationStatus(prevStatus);
        const msg =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to update application status.";
        setApplicationStatusError(msg);
      } finally {
        setApplicationStatusUpdating(false);
      }
    },
    [
      canUpdateApplicationStatus,
      candidateId,
      localApplicationStatus,
      openRejectModal,
      user?.id,
    ],
  );
  const handleHeroStageChange = useCallback(
    async (e: React.ChangeEvent<HTMLSelectElement>) => {
      const newStage = normalizePipelineStageId(e.target.value);
      const currentStage = normalizePipelineStageId(localStage);
      if (!canUpdateStage || candidateId == null || newStage === currentStage) {
        return;
      }
      const prev = localStage;
      setLocalStage(newStage);
      setStageUpdating(true);
      try {
        await apiJson(`/candidates/${candidateId}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            new_status: toPipelineStageApiStatus(newStage),
            ...(user?.id ? { user_uuid: user.id } : {}),
          }),
        });
      } catch {
        setLocalStage(prev);
      } finally {
        setStageUpdating(false);
      }
    },
    [canUpdateStage, candidateId, localStage, user?.id],
  );
  const displayCandidateEmail = displayCandidate.email?.trim();
  /** No address, no rejection email — the toggle stays off and unusable. */
  const canSendRejectEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    displayCandidateEmail ?? "",
  );
  const linkedInOutreachReady = useMemo(
    () =>
      Boolean(
        displayCandidate.linkedIn?.trim() &&
          displayCandidate.cookiesValue?.trim() &&
          displayCandidate.userAgent?.trim() &&
          user?.id,
      ),
    [displayCandidate, user?.id],
  );
  const linkedInOutreachAvailable = useMemo(
    () => Boolean(displayCandidate.linkedIn?.trim()),
    [displayCandidate.linkedIn],
  );
  const linkedInOutreachMissingFields = useMemo(() => {
    const missing: string[] = [];
    if (!displayCandidate.linkedIn?.trim()) missing.push("LinkedIn profile");
    if (!displayCandidate.cookiesValue?.trim()) missing.push("cookies");
    if (!displayCandidate.userAgent?.trim()) missing.push("user agent");
    if (!user?.id) missing.push("signed-in user");
    return missing;
  }, [displayCandidate, user?.id]);
  const canComposeEmail = Boolean(displayCandidateEmail);
  const canComposeLinkedIn =
    linkedInOutreachReady && linkedinCookieExpired !== true;
  const canComposeMessage =
    messageChannel === "email" ? canComposeEmail : canComposeLinkedIn;

  useEffect(() => {
    if (activeTab !== "messages") return;
    if (!displayCandidateEmail && linkedInOutreachAvailable) {
      setMessageChannel("linkedin");
    } else if (displayCandidateEmail && !linkedInOutreachAvailable) {
      setMessageChannel("email");
    }
  }, [
    activeTab,
    candidateId,
    displayCandidateEmail,
    linkedInOutreachAvailable,
  ]);
  const parsedJobId =
    candidate.jobId ??
    (jobId && !Number.isNaN(Number(jobId)) ? Number(jobId) : null);
  // Same audience as the "Prep sheet" button inside the Messages tab, limited to
  // a saved candidate on a job, since generation needs both.
  const showPrepSheetAction =
    visibleTabs.some((tab) => tab.id === "messages") &&
    candidateId != null &&
    parsedJobId != null;
  const reviewOutcomeRating =
    localReviewOutcome?.rating ??
    transcriptionReviewResult?.rating ??
    candidate.transcriptReviewRating ??
    0;
  const reviewOutcomeHtml =
    localReviewOutcome?.html ??
    transcriptionReviewResult?.content ??
    candidate.transcriptReviewHtml ??
    "";
  const displayQuestionReviews =
    transcriptionReviewResult?.questionReviews ??
    candidate.transcriptQuestionReviews ??
    [];
  const hasReviewOutcome = Boolean(reviewOutcomeHtml.trim());
  const canEditReviewOutcome =
    !publicView &&
    candidateId != null &&
    parsedJobId != null &&
    !isCompanyScopedUser &&
    (user?.role === "admin" || user?.role === "recruiter") &&
    hasReviewOutcome;
  const hydrateReviewOutcomeDraft = useCallback(() => {
    setReviewOutcomeDraftRating(reviewOutcomeRating);
    setReviewOutcomeDraftHtml(reviewOutcomeHtml);
    setReviewOutcomeSaveError(null);
  }, [reviewOutcomeHtml, reviewOutcomeRating]);
  const handleSaveReviewOutcome = useCallback(async () => {
    if (candidateId == null || parsedJobId == null) return;
    setReviewOutcomeSaveLoading(true);
    setReviewOutcomeSaveError(null);
    try {
      const res = await apiJson<{
        candidate_id: number;
        job_id: number;
        transcript_rating: number;
        transcript_review: string;
      }>("/candidates/review-outcome", {
        method: "PATCH",
        body: JSON.stringify({
          candidate_id: candidateId,
          job_id: parsedJobId,
          transcript_rating: reviewOutcomeDraftRating,
          transcript_review: reviewOutcomeDraftHtml,
        }),
      });
      const next = {
        rating: res.transcript_rating,
        html: res.transcript_review,
      };
      setLocalReviewOutcome(next);
      setTranscriptionReviewResult((prev) => ({
        rating: next.rating,
        content: next.html,
        ...(prev?.questionReviews?.length
          ? { questionReviews: prev.questionReviews }
          : displayQuestionReviews.length > 0
            ? { questionReviews: displayQuestionReviews }
            : {}),
      }));
      setReviewOutcomeEditing(false);
      if (onPersonalSaved) {
        try {
          await onPersonalSaved();
          setLocalReviewOutcome(null);
        } catch {
          // Keep local review outcome if refresh fails; save already succeeded.
        }
      }
    } catch {
      setReviewOutcomeSaveError(
        "Failed to save review outcome. Please try again.",
      );
    } finally {
      setReviewOutcomeSaveLoading(false);
    }
  }, [
    candidateId,
    onPersonalSaved,
    parsedJobId,
    reviewOutcomeDraftHtml,
    reviewOutcomeDraftRating,
    displayQuestionReviews,
  ]);
  const interviewScheduleText = useMemo(() => {
    const raw = initialRequestAction?.scheduledInterviewAt?.trim();
    if (!raw) return "";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString([], {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [initialRequestAction?.scheduledInterviewAt]);
  useEffect(() => {
    const requestType = initialRequestAction?.requestType;
    if (!requestType) return;
    const actionKey = `${candidateId ?? "new"}:${requestType}:${initialRequestAction?.scheduledInterviewAt ?? ""}`;
    if (lastAutoActionKeyRef.current === actionKey) return;
    lastAutoActionKeyRef.current = actionKey;
    if (requestType === "interview_request") {
      const candidateName = (displayCandidate.name || "").trim() || "there";
      const whenLine = interviewScheduleText
        ? `The interview is scheduled for ${interviewScheduleText}.`
        : "Please share your availability for the interview.";
      setActiveTab("messages");
      setSelectedTemplateId(null);
      setEmailSendError(null);
      setEmailSendSuccess(false);
      setMessageBody(
        `Hi ${candidateName},\n\nHope you're doing well. ${whenLine}\n\nPlease confirm if this time works for you.\n\nBest regards,`,
      );
      return;
    }
    if (requestType === "send_offer" || requestType === "offer") {
      setActiveTab("messages");
      setSendOfferModalOpen(true);
    }
  }, [
    candidateId,
    displayCandidate.name,
    initialRequestAction?.requestType,
    initialRequestAction?.scheduledInterviewAt,
    interviewScheduleText,
  ]);

  const commentEntries = useMemo(() => {
    const list = Array.isArray(comments) ? comments : [];
    return list
      .filter(
        (c) => (c.trigger_name ?? "").toLowerCase().trim() === "add_comment",
      )
      .map((c) => ({
        createdAt: c.created_at,
        text: extractCommentText(c.payload),
      }))
      .filter((c) => c.text)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [comments]);

  const candidateCommentEntries = useMemo(() => {
    const list = Array.isArray(localCandidateComments) ? localCandidateComments : [];
    return list
      .map((entry) => ({
        commentId: (entry.comment_id ?? "").trim() || null,
        createdAt: entry.created_at,
        updatedAt: entry.updated_at,
        text: (entry.comment ?? "").trim(),
        userUuid: entry.user_uuid ?? null,
        commentType: normalizeCommentType(entry.comment_type),
        commenterName: (entry.commenter_name ?? "").trim(),
        attachments: Array.isArray(entry.attachments) ? entry.attachments : [],
      }))
      .filter(
        (entry) =>
          entry.text.length > 0 ||
          (Array.isArray(entry.attachments) && entry.attachments.length > 0),
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt ?? "").getTime() -
          new Date(a.createdAt ?? "").getTime(),
      );
  }, [localCandidateComments]);

  const allCommentEntries = useMemo(() => {
    const triggerComments = commentEntries.map((entry) => ({
      id: `trigger-${entry.createdAt}-${entry.text.slice(0, 16)}`,
      createdAt: entry.createdAt,
      text: entry.text,
      isMine: false,
      source: "Trigger",
      authorLabel: "System",
      sourceTag: "Trigger",
    }));
    const savedComments = candidateCommentEntries.map((entry) => {
      const isMine = Boolean(
        user?.id && entry.userUuid && entry.userUuid === user.id,
      );
      return {
        id:
          entry.commentId != null
            ? `saved-${entry.commentId}`
            : `saved-${entry.createdAt ?? "na"}-${entry.text.slice(0, 16)}`,
        commentId: entry.commentId,
        createdAt: entry.createdAt ?? "",
        updatedAt: entry.updatedAt ?? "",
        text: entry.text,
        attachments: entry.attachments,
        isMine,
        source: "Comment",
        authorLabel: isMine ? "You" : entry.commenterName || null,
        commentType: entry.commentType,
        sourceTag: formatCommentTypeLabel(entry.commentType),
      };
    });
    const visibleSavedComments =
      isCompanyScopedUser || publicView
        ? savedComments.filter((entry) => entry.commentType === "public")
        : savedComments;
    const mergedComments =
      isCompanyScopedUser || publicView
        ? visibleSavedComments
        : [...triggerComments, ...visibleSavedComments];
    return mergedComments.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }, [
    candidateCommentEntries,
    commentEntries,
    isCompanyScopedUser,
    publicView,
    user?.id,
  ]);

  const toggleExpandedComment = useCallback((id: string) => {
    setExpandedCommentIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const beginEditComment = useCallback(
    (args: { commentId: string; body: string; type: CommentType }) => {
      setEditingCommentId(args.commentId);
      setEditingCommentBody(args.body);
      setEditingCommentType(args.type);
      setCommentEditError(null);
    },
    [],
  );

  const cancelEditComment = useCallback(() => {
    setEditingCommentId(null);
    setEditingCommentBody("");
    setCommentEditError(null);
  }, []);

  const handleUpdateComment = useCallback(
    async (args: {
      candidateId: number;
      commentId: string;
      nextBody: string;
      nextType: CommentType;
      prevBody: string;
      prevType: CommentType;
    }) => {
      if (!user?.id) {
        setCommentEditError("User is missing.");
        return;
      }
      const bodyTrimmed = args.nextBody.trim();
      const bodyChanged = bodyTrimmed !== args.prevBody.trim();
      const typeChanged = args.nextType !== args.prevType;
      if (!bodyChanged && !typeChanged) {
        setCommentEditError("Nothing to update.");
        return;
      }
      if (bodyChanged && !hasCommentHtmlContent(bodyTrimmed)) {
        setCommentEditError("Comment cannot be empty.");
        return;
      }

      setCommentEditLoading(true);
      setCommentEditError(null);
      try {
        const res = await apiJson<{
          candidate_id?: number;
          candidates_comments?: CandidateSavedComment[] | null;
        }>(`/candidates/${args.candidateId}/comments/${encodeURIComponent(args.commentId)}`, {
          method: "PATCH",
          body: JSON.stringify({
            ...(bodyChanged ? { comment: bodyTrimmed } : {}),
            ...(typeChanged ? { comment_type: args.nextType } : {}),
          }),
        });
        const nextComments = Array.isArray(res?.candidates_comments)
          ? res.candidates_comments
          : null;
        if (nextComments) setLocalCandidateComments(nextComments);
        cancelEditComment();
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to update comment";
        setCommentEditError(msg);
      } finally {
        setCommentEditLoading(false);
      }
    },
    [cancelEditComment, user?.id],
  );

  const handleDeleteComment = useCallback(
    async (args: { candidateId: number; commentId: string }) => {
      if (!user?.id) return false;
      setCommentEditLoading(true);
      setCommentEditError(null);
      try {
        const res = await apiJson<{
          candidate_id?: number;
          candidates_comments?: CandidateSavedComment[] | null;
        }>(`/candidates/${args.candidateId}/comments/${encodeURIComponent(args.commentId)}`, {
          method: "DELETE",
        });
        const nextComments = Array.isArray(res?.candidates_comments)
          ? res.candidates_comments
          : null;
        if (nextComments) {
          setLocalCandidateComments(nextComments);
        } else {
          // API may omit the list — still remove locally so UI stays consistent.
          setLocalCandidateComments((prev) =>
            prev.filter((c) => (c.comment_id ?? "").trim() !== args.commentId),
          );
        }
        if (editingCommentId === args.commentId) cancelEditComment();
        return true;
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to delete comment";
        setCommentEditError(msg);
        return false;
      } finally {
        setCommentEditLoading(false);
      }
    },
    [cancelEditComment, editingCommentId, user?.id],
  );

  const handleSendEmail = useCallback(async () => {
    const to = displayCandidateEmail;
    if (!to) {
      setEmailSendError("Candidate email is missing.");
      setEmailSendSuccess(false);
      return;
    }
    const hasPrepSheet = Boolean(selectedPrepSheetForMessage);
    const hasFileAttachments = emailAttachments.length > 0;
    const subject = hasPrepSheet
      ? "Your interview prep sheet"
      : `${displayJobTitle || "Role"} - UPDATED`;
    const body = messageBody.trim();
    if (!body && !hasPrepSheet && !hasFileAttachments) {
      setEmailSendError("Please enter a message or attach a file.");
      setEmailSendSuccess(false);
      return;
    }
    setEmailSendLoading(true);
    setEmailSendError(null);
    setEmailSendSuccess(false);
    try {
      const attachments: EmailAttachmentRef[] = [];

      if (selectedPrepSheetForMessage) {
        const sheet = selectedPrepSheetForMessage;
        const docxBlob = await buildPrepSheetDocxBlob(sheet);
        const fileName = prepSheetDocxFileName(sheet);
        const file = new File([docxBlob], fileName, {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });
        const uploaded = await uploadEmailAttachment(file, candidateId);
        const attachmentTitle = prepSheetDocumentTitle(sheet).replace(
          /[^\w\s.-]+/g,
          "",
        ).trim();
        attachments.push({
          gcs_url: uploaded.gcs_url,
          filename: attachmentTitle
            ? `${attachmentTitle}.docx`
            : uploaded.filename || fileName,
          content_type: uploaded.content_type,
        });
      }

      for (const file of emailAttachments) {
        const validationError = validateEmailAttachment(file);
        if (validationError) {
          throw new Error(validationError);
        }
        const uploaded = await uploadEmailAttachment(file, candidateId);
        attachments.push({
          gcs_url: uploaded.gcs_url,
          filename: uploaded.filename || file.name,
          content_type: uploaded.content_type,
        });
      }

      await sendEmail({
        email: to,
        subject,
        body:
          body ||
          (hasPrepSheet
            ? DEFAULT_PREP_SHEET_EMAIL_BODY
            : "Please see the attached file(s)."),
        candidate_id: candidateId ?? null,
        sent_by_user_id: user?.id ?? null,
        ...(attachments.length ? { attachments } : {}),
      });
      setEmailSendSuccess(true);
      setMessageBody("");
      setSelectedTemplateId(null);
      setSelectedPrepSheetForMessage(null);
      setEmailAttachments([]);
      if (candidateId != null) {
        try {
          const res = await apiJson<EmailLog[]>(`/email/logs/${candidateId}`);
          setEmailLogs(Array.isArray(res) ? res : []);
          setEmailLogsError(null);
        } catch {
          // Keep send success; history refresh can fail independently.
        }
      }
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to send email";
      setEmailSendError(msg);
    } finally {
      setEmailSendLoading(false);
    }
  }, [
    candidateId,
    displayCandidateEmail,
    displayJobTitle,
    emailAttachments,
    messageBody,
    selectedPrepSheetForMessage,
    user?.id,
  ]);

  const handleSendLinkedInMessage = useCallback(async () => {
    const linkedIn = displayCandidate.linkedIn?.trim();
    // Backend requires a batch id; default to 1 when the candidate has none.
    const batchId =
      displayCandidate.batchId != null &&
      Number.isFinite(displayCandidate.batchId)
        ? displayCandidate.batchId
        : 1;
    const cookiesValue = displayCandidate.cookiesValue?.trim();
    const userAgent = displayCandidate.userAgent?.trim();
    const body = messageBody.trim();
    if (!user?.id) {
      setEmailSendError("You must be signed in to send a LinkedIn message.");
      setEmailSendSuccess(false);
      return;
    }
    if (!linkedIn) {
      setEmailSendError("Candidate LinkedIn profile is missing.");
      setEmailSendSuccess(false);
      return;
    }
    if (!cookiesValue) {
      setEmailSendError("LinkedIn session cookies are missing for this candidate.");
      setEmailSendSuccess(false);
      return;
    }
    if (!userAgent) {
      setEmailSendError("LinkedIn user agent is missing for this candidate.");
      setEmailSendSuccess(false);
      return;
    }
    if (!body) {
      setEmailSendError("Please enter a message.");
      setEmailSendSuccess(false);
      return;
    }

    setEmailSendLoading(true);
    setEmailSendError(null);
    setEmailSendSuccess(false);
    try {
      const cookieStatus = await ensureLinkedInCookieChecked();
      if (cookieStatus.expired) {
        setCookieExpiredModalOpen(true);
        setEmailSendError(
          cookieStatus.message?.trim() ||
            "LinkedIn cookie expired. Update it from the extension to send messages.",
        );
        return;
      }

      const candidateName = (displayCandidate.name || "Candidate").trim();
      const profileUrl = canonicalLinkedInProfileUrl(linkedIn) || linkedIn;
      // Agent prepends `Hi {name},` from profiles — don't send it twice.
      const outreachMsg = stripLinkedInGreetingPrefix(body, candidateName);
      const result = await sendLinkedInOutreachMessage({
        user_id: user.id,
        batch_id: batchId,
        cookies_value: cookiesValue,
        user_agent: userAgent,
        profiles: { [candidateName]: profileUrl },
        msg: outreachMsg,
      });
      const notice = linkedInSendNotice(result);
      setLinkedinSendNotice(notice);
      setEmailSendSuccess(true);
      setMessageBody("");
      setSelectedTemplateId(null);
      const optimistic: LinkedInOutreachMessage = {
        id: result.requestId ? `local-${result.requestId}` : `local-${Date.now()}`,
        // History stores the msg we send. The agent adds "Hi {name}," only on
        // LinkedIn, so don't preview that greeting while the send is in progress.
        body: dedupeLeadingGreetingLines(outreachMsg),
        status: result.scheduled ? "scheduled" : result.status || "sent",
        createdAt: new Date().toISOString(),
        linkedinProfileUrl: profileUrl,
        requestId: result.requestId,
        batchId,
        isSent: null,
      };
      setLinkedinMessages((prev) => [...prev, optimistic]);
      try {
        const messages = await fetchLinkedInOutreachMessages(
          profileUrl,
          parsedJobId,
        );
        setLinkedinMessages((prev) =>
          mergeLinkedInOutreachMessages(prev, messages),
        );
        setLinkedinMessagesError(null);
      } catch {
        // Schedule succeeded; history refresh can fail independently.
      }
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to send LinkedIn message";
      setEmailSendError(msg);
    } finally {
      setEmailSendLoading(false);
    }
  }, [
    displayCandidate.batchId,
    displayCandidate.cookiesValue,
    displayCandidate.linkedIn,
    displayCandidate.name,
    displayCandidate.userAgent,
    ensureLinkedInCookieChecked,
    messageBody,
    parsedJobId,
    user?.id,
  ]);

  const handleSendMessage = useCallback(() => {
    if (messageChannel === "linkedin") {
      void handleSendLinkedInMessage();
      return;
    }
    void handleSendEmail();
  }, [handleSendEmail, handleSendLinkedInMessage, messageChannel]);

  const handleSendComment = useCallback(async () => {
    if (candidateId == null) {
      setCommentSendError("Please save the candidate first to add comments.");
      setCommentSendSuccess(false);
      return;
    }
    if (!user?.id) {
      setCommentSendError("User is missing.");
      setCommentSendSuccess(false);
      return;
    }
    const body = commentBody.trim();
    const hasText = hasCommentHtmlContent(body);
    if (!hasText && commentAttachments.length === 0) {
      setCommentSendError("Please enter a comment.");
      setCommentSendSuccess(false);
      return;
    }

    setCommentSendLoading(true);
    setCommentSendError(null);
    setCommentSendSuccess(false);
    try {
      const attachmentRefs: Array<{ gcs_url: string }> = [];
      for (const f of commentAttachments) {
        const err = validateCandidateCommentAttachment(f);
        if (err) throw new Error(err);
        const uploaded = await uploadCandidateCommentAttachment(candidateId, f);
        if (!uploaded?.gcs_url) {
          throw new Error("Attachment upload failed (missing URL).");
        }
        attachmentRefs.push({ gcs_url: uploaded.gcs_url });
      }

      const res = await apiJson<{
        candidate_id?: number;
        candidates_comments?: CandidateSavedComment[] | null;
      }>(`/candidates/${candidateId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          comment: body,
          user_uuid: user.id,
          ...(attachmentRefs.length ? { attachments: attachmentRefs } : {}),
          ...(isCompanyScopedUser
            ? { comment_type: "public" }
            : canChooseCommentType
              ? { comment_type: commentType }
              : {}),
        }),
      });
      setCommentSendSuccess(true);
      setCommentBody("");
      setCommentAttachments([]);
      const nextComments = Array.isArray(res?.candidates_comments)
        ? res.candidates_comments
        : null;
      if (nextComments) {
        setLocalCandidateComments(nextComments);
      } else {
        // Fallback for unexpected response shape.
        setLocalCandidateComments((prev) => [
          ...prev,
          {
            comment: body,
            user_uuid: user.id,
            created_at: new Date().toISOString(),
            ...(attachmentRefs.length ? { attachments: attachmentRefs } : {}),
            ...(isCompanyScopedUser
              ? { comment_type: "public" }
              : canChooseCommentType
                ? { comment_type: commentType }
                : {}),
          },
        ]);
      }
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to post comment";
      setCommentSendError(msg);
    } finally {
      setCommentSendLoading(false);
    }
  }, [
    candidateId,
    canChooseCommentType,
    commentBody,
    commentType,
    commentAttachments,
    isCompanyScopedUser,
    user?.id,
  ]);

  const openOfferEquipmentModal = useCallback(() => {
    setOfferEquipmentModalError(null);
    setOfferEquipmentDraft({
      jobEquipment:
        offerJobEquipment.length > 0
          ? [...offerJobEquipment]
          : [...DEFAULT_OFFER_JOB_EQUIPMENT],
      descriptionSpecs: offerDescriptionSpecs,
    });
    setOfferEquipmentModalOpen(true);
  }, [offerDescriptionSpecs, offerJobEquipment]);

  const closeOfferEquipmentModal = useCallback(() => {
    setOfferEquipmentModalOpen(false);
    setOfferEquipmentModalError(null);
    setOfferProvideEquipment(
      offerJobEquipment.length > 0 && offerDescriptionSpecs.trim().length > 0,
    );
  }, [offerDescriptionSpecs, offerJobEquipment.length]);

  const handleOfferEquipmentModalSave = useCallback(() => {
    if (offerEquipmentDraft.jobEquipment.length === 0) {
      setOfferEquipmentModalError("Please add at least one equipment item.");
      return;
    }
    if (!offerEquipmentDraft.descriptionSpecs.trim()) {
      setOfferEquipmentModalError("Please add equipment specifications.");
      return;
    }
    setOfferJobEquipment([...offerEquipmentDraft.jobEquipment]);
    setOfferDescriptionSpecs(offerEquipmentDraft.descriptionSpecs.trim());
    setOfferEquipmentSaved(true);
    setOfferProvideEquipment(true);
    setOfferEquipmentModalOpen(false);
    setOfferEquipmentModalError(null);
    setInterviewRequestSuccess(false);
  }, [offerEquipmentDraft]);

  const handleOfferEquipmentToggle = useCallback(() => {
    if (interviewRequestLoading || candidateId == null) return;
    if (offerProvideEquipment) {
      setOfferProvideEquipment(false);
      setOfferEquipmentSaved(false);
      setOfferJobEquipment([]);
      setOfferDescriptionSpecs("");
      setOfferEquipmentModalOpen(false);
      setOfferEquipmentModalError(null);
      setInterviewRequestSuccess(false);
      return;
    }
    setOfferProvideEquipment(true);
    openOfferEquipmentModal();
    setInterviewRequestSuccess(false);
  }, [
    candidateId,
    interviewRequestLoading,
    offerProvideEquipment,
    openOfferEquipmentModal,
  ]);

  const handleSendInterviewRequest = useCallback(async () => {
    if (!canRequestInterview) {
      setInterviewRequestError("You are not allowed to create client requests.");
      setInterviewRequestSuccess(false);
      return;
    }
    if (candidateId == null) {
      setInterviewRequestError(
        "Please save the candidate first to send a request.",
      );
      setInterviewRequestSuccess(false);
      return;
    }
    if (!user?.id) {
      setInterviewRequestError("User is missing.");
      setInterviewRequestSuccess(false);
      return;
    }
    const description = interviewRequestDescription.trim();
    if (!description) {
      setInterviewRequestError("Please add request details.");
      setInterviewRequestSuccess(false);
      return;
    }

    let scheduledAtIso: string;
    let startDateValue: string;

    if (clientRequestType === "send_offer") {
      const now = new Date();
      scheduledAtIso = now.toISOString();
      startDateValue = clientOfferStartDate.trim();
      if (!startDateValue) {
        setInterviewRequestError("Please select a start date.");
        setInterviewRequestSuccess(false);
        return;
      }
      if (offerProvideEquipment) {
        if (offerJobEquipment.length === 0) {
          setInterviewRequestError("Please add at least one equipment item.");
          setInterviewRequestSuccess(false);
          return;
        }
        if (!offerDescriptionSpecs.trim()) {
          setInterviewRequestError("Please add equipment specifications.");
          setInterviewRequestSuccess(false);
          return;
        }
      }
    } else {
      const parsedInterviewSlots = interviewSlots
        .map(parseInterviewSlotDatetime)
        .filter((d): d is Date => d != null);
      if (parsedInterviewSlots.length === 0) {
        setInterviewRequestError("Please add at least one interview date and time.");
        setInterviewRequestSuccess(false);
        return;
      }
      scheduledAtIso = parsedInterviewSlots[0].toISOString();
      startDateValue = "";
    }

    setInterviewRequestLoading(true);
    setInterviewRequestError(null);
    setInterviewRequestSuccess(false);
    try {
      const payload: Record<string, unknown> = {
        user_uuid: user.id,
        candidate_id: candidateId,
        scheduled_interview_at: scheduledAtIso,
        request_description: description,
        request_type: clientRequestType,
      };
      if (clientRequestType === "send_offer") {
        payload.start_date = startDateValue;
        payload.provide_equipment = offerProvideEquipment === true;
        if (offerProvideEquipment) {
          payload.job_equipment = offerJobEquipment;
          payload.offer_description = splitOfferDescriptionLines(offerDescriptionSpecs);
        }
      } else {
        const parsedInterviewSlots = interviewSlots
          .map(parseInterviewSlotDatetime)
          .filter((d): d is Date => d != null);
        const additionalSlots = parsedInterviewSlots
          .slice(1)
          .map((d) => d.toISOString());
        if (additionalSlots.length > 0) {
          payload.proposed_interview_slots = additionalSlots;
        }
      }
      await apiJson<unknown>("/client-requests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setInterviewRequestSuccess(true);
      setInterviewRequestDescription("");
      setClientOfferStartDate("");
      setInterviewSlots([]);
      setOfferProvideEquipment(false);
      setOfferJobEquipment([]);
      setOfferDescriptionSpecs("");
      setOfferEquipmentSaved(false);
      setOfferEquipmentModalOpen(false);
      setOfferEquipmentModalError(null);
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to send request";
      setInterviewRequestError(msg);
    } finally {
      setInterviewRequestLoading(false);
    }
  }, [
    canRequestInterview,
    candidateId,
    clientRequestType,
    interviewRequestDescription,
    interviewSlots,
    offerDescriptionSpecs,
    offerJobEquipment,
    offerProvideEquipment,
    clientOfferStartDate,
    user?.id,
  ]);

  const fetchEmailLogs = useCallback(async () => {
    if (candidateId == null) {
      setEmailLogs([]);
      setEmailLogsError(null);
      return;
    }
    setEmailLogsLoading(true);
    setEmailLogsError(null);
    try {
      const res = await apiJson<EmailLog[]>(`/email/logs/${candidateId}`);
      setEmailLogs(Array.isArray(res) ? res : []);
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to load message history";
      setEmailLogsError(msg);
      setEmailLogs([]);
    } finally {
      setEmailLogsLoading(false);
    }
  }, [candidateId]);

  const fetchLinkedInMessages = useCallback(async (options?: { background?: boolean }) => {
    const linkedIn = displayCandidate.linkedIn?.trim();
    if (!linkedIn) {
      setLinkedinMessages([]);
      setLinkedinMessagesError(null);
      return;
    }
    if (!options?.background) {
      setLinkedinMessagesLoading(true);
      setLinkedinMessagesError(null);
    }
    try {
      const messages = await fetchLinkedInOutreachMessages(linkedIn, parsedJobId);
      setLinkedinMessages((prev) =>
        mergeLinkedInOutreachMessages(prev, messages),
      );
      if (options?.background) setLinkedinMessagesError(null);
    } catch (e: unknown) {
      if (options?.background) return;
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to load LinkedIn messages";
      setLinkedinMessagesError(msg);
      setLinkedinMessages([]);
    } finally {
      if (!options?.background) setLinkedinMessagesLoading(false);
    }
  }, [displayCandidate.linkedIn, parsedJobId]);

  const fetchPrepSheet = useCallback(async () => {
    if (candidateId == null) {
      setPrepSheets([]);
      setPrepSheetError(null);
      return;
    }
    setPrepSheetLoading(true);
    setPrepSheetError(null);
    try {
      const normalizedList = await listPrepSheetsForCandidate(candidateId);
      setPrepSheets(normalizedList);
      setPrepSheetInterviewerType(
        normalizedList[0]?.interviewer_type ?? "Technical",
      );
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "No prep sheet found yet.";
      setPrepSheetError(msg);
      setPrepSheets([]);
    } finally {
      setPrepSheetLoading(false);
    }
  }, [candidateId]);

  const fetchPrepSheetPrompt = useCallback(async (jobIdNum: number) => {
    setPrepSheetPromptLoading(true);
    setPrepSheetError(null);
    try {
      const res = await apiJson<{
        initial_prompt?: string;
        task_prompt?: string;
      }>(`/prep-sheets/prompt/${jobIdNum}`);
      setPrepSheetInitialPrompt(res?.initial_prompt?.trim() || "");
      setPrepSheetTaskPrompt(res?.task_prompt?.trim() || "");
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to load prep sheet prompt";
      setPrepSheetError(msg);
      setPrepSheetInitialPrompt("");
      setPrepSheetTaskPrompt("");
    } finally {
      setPrepSheetPromptLoading(false);
    }
  }, []);

  const openPrepSheetModal = useCallback(() => {
    setPrepSheetModalOpen(true);
    setPrepSheetSendError(null);
    setPrepSheetSendSuccess(false);
    setPrepSheetInitialPrompt("");
    setPrepSheetTaskPrompt("");
    void fetchPrepSheet();
    if (parsedJobId == null) {
      setPrepSheetSendError("Job ID is missing.");
      return;
    }
    void fetchPrepSheetPrompt(parsedJobId);
  }, [fetchPrepSheet, fetchPrepSheetPrompt, parsedJobId]);

  const openSendPrepSheetModal = useCallback(() => {
    setSendPrepSheetModalOpen(true);
    setSendPrepSheetError(null);
    if (candidateId == null) {
      setSendPrepSheetError("Please save the candidate first.");
      return;
    }
    void fetchPrepSheet();
  }, [candidateId, fetchPrepSheet]);

  const handleSelectPrepSheetForMessage = useCallback(
    (sheet: PrepSheetResponse) => {
      setSelectedPrepSheetForMessage(sheet);
      setMessageBody(DEFAULT_PREP_SHEET_EMAIL_BODY);
      setSelectedTemplateId(null);
      setEmailSendError(null);
      setEmailSendSuccess(false);
      setSendPrepSheetModalOpen(false);
    },
    [],
  );

  const handleClearPrepSheetAttachment = useCallback(() => {
    setSelectedPrepSheetForMessage(null);
  }, []);

  const handleSavePrepSheet = useCallback(async () => {
    if (candidateId == null) {
      setPrepSheetSendError("Please save the candidate first.");
      return;
    }
    if (parsedJobId == null) {
      setPrepSheetSendError("Job ID is missing.");
      return;
    }
    if (!user?.id) {
      setPrepSheetSendError("User ID is missing.");
      return;
    }

    setPrepSheetSending(true);
    setPrepSheetSendError(null);
    setPrepSheetSendSuccess(false);
    try {
      await apiJson("/prep-sheets/prompt", {
        method: "POST",
        body: JSON.stringify({
          job_id: parsedJobId,
          data: {
            initial_prompt: prepSheetInitialPrompt,
            task_prompt: prepSheetTaskPrompt,
          },
        }),
      });
      await apiJson<unknown>("/prep-sheets", {
        method: "POST",
        body: JSON.stringify({
          candidate_id: candidateId,
          job_id: parsedJobId,
          interviewer_type: prepSheetInterviewerType,
          requested_by: user.id,
        }),
      });
      setPrepSheetSendSuccess(true);
      await fetchPrepSheet();
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to save prep sheet";
      setPrepSheetSendError(msg);
    } finally {
      setPrepSheetSending(false);
    }
  }, [
    candidateId,
    fetchPrepSheet,
    parsedJobId,
    prepSheetInitialPrompt,
    prepSheetInterviewerType,
    prepSheetTaskPrompt,
    user?.id,
  ]);

  useEffect(() => {
    if (publicView || activeTab !== "messages") return;
    if (messageChannel === "email") {
      void fetchEmailLogs();
      return;
    }
    void fetchLinkedInMessages();
  }, [
    activeTab,
    fetchEmailLogs,
    fetchLinkedInMessages,
    messageChannel,
    publicView,
  ]);

  const linkedinSendInProgress = linkedinMessages.some(
    (message) => linkedInOutreachBubbleKind(message) === "pending",
  );
  useEffect(() => {
    if (publicView || activeTab !== "messages" || messageChannel !== "linkedin") {
      return;
    }
    if (!linkedinSendInProgress) return;
    const timer = window.setInterval(() => {
      void fetchLinkedInMessages({ background: true });
    }, 6000);
    return () => window.clearInterval(timer);
  }, [
    activeTab,
    fetchLinkedInMessages,
    linkedinSendInProgress,
    messageChannel,
    publicView,
  ]);

  const scrollMessagesToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = messagesThreadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (activeTab !== "messages") return;
    const loading =
      messageChannel === "email" ? emailLogsLoading : linkedinMessagesLoading;
    if (loading) return;
    const timer = window.setTimeout(() => {
      scrollMessagesToBottom("smooth");
    }, 50);
    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    emailLogs,
    emailLogsLoading,
    linkedinMessages,
    linkedinMessagesLoading,
    messageChannel,
    scrollMessagesToBottom,
  ]);

  useEffect(() => {
    setLocalCandidateComments(Array.isArray(candidatesComments) ? candidatesComments : []);
  }, [candidateId, candidatesComments]);

  useEffect(() => {
    if (!commentSendSuccess) return;
    const timer = window.setTimeout(() => {
      setCommentSendSuccess(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [commentSendSuccess]);

  useEffect(() => {
    setClientRequestType("interview_request");
    setInterviewRequestDescription("");
    setInterviewSlots([]);
    setOfferProvideEquipment(false);
    setOfferJobEquipment([]);
    setOfferDescriptionSpecs("");
    setOfferEquipmentSaved(false);
    setOfferEquipmentModalOpen(false);
    setOfferEquipmentModalError(null);
    setInterviewRequestError(null);
    setInterviewRequestSuccess(false);
  }, [candidateId]);

  useEffect(() => {
    if (!interviewRequestSuccess) return;
    const timer = window.setTimeout(() => {
      setInterviewRequestSuccess(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [interviewRequestSuccess]);

  const hydratePersonalDraft = useCallback(() => {
    const name = (displayCandidate.name ?? "").trim();
    const email = (displayCandidate.email ?? "").trim();
    const phone = (displayCandidate.phone ?? "").trim();
    const linkedin = (displayCandidate.linkedIn ?? "").trim();
    const address = (displayCandidate.address ?? "").trim();
    const seniority = (displayCandidate.seniority ?? "").trim();
    const salary_expectation = (displayCandidate.salaryExpectation ?? "").trim();
    const language = normalizeCandidateLanguageFromApi(displayCandidate.language);
    const ratingStr =
      typeof displayRating === "number" && Number.isFinite(displayRating)
        ? String(displayRating)
        : "0";
    const bill_rate =
      displayCandidate.billRate != null ? String(displayCandidate.billRate) : "";
    setPersonalDraft({
      name,
      email,
      phone,
      linkedin,
      address,
      seniority,
      salary_expectation,
      language,
      rating: ratingStr,
      bill_rate,
    });
    setPersonalBaselineRating(ratingStr);
    setPendingGenerateIq(null);
    setPersonalSaveError(null);
  }, [
    displayCandidate.address,
    displayCandidate.email,
    displayCandidate.language,
    displayCandidate.linkedIn,
    displayCandidate.name,
    displayCandidate.phone,
    displayCandidate.salaryExpectation,
    displayCandidate.seniority,
    displayRating,
    displayCandidate.billRate,
  ]);

  useEffect(() => {
    hydratePersonalDraft();
    setDetailsEditing(false);
  }, [candidateId, hydratePersonalDraft]);

  const applyPersonalSaveResult = useCallback(
    (updates: CandidatePersonalDraft) => {
      const ratingNum = Number.parseFloat(updates.rating);
      setPersonalOverrides({
        name: updates.name.trim(),
        email: updates.email,
        phone: updates.phone,
        linkedIn: updates.linkedin,
        address: updates.address,
        seniority: updates.seniority,
        salaryExpectation: updates.salary_expectation.trim() || undefined,
        language: updates.language,
        ratingDisplay: Number.isFinite(ratingNum) ? ratingNum : 0,
        billRate: updates.bill_rate ? Number(updates.bill_rate) : undefined,
      });
      setPersonalBaselineRating(updates.rating.trim() || "0");
      setDetailsEditing(false);
      setGenerateIqModalOpen(false);
      setPendingGenerateIq(null);
    },
    [],
  );

  const savePersonal = useCallback(
    async (args: { generate_IQ: boolean }) => {
      const draftUpdates: CandidatePersonalDraft = {
        name: personalDraft.name.trim(),
        email: personalDraft.email.trim(),
        phone: personalDraft.phone.trim(),
        linkedin: personalDraft.linkedin.trim(),
        address: personalDraft.address.trim(),
        seniority: personalDraft.seniority.trim(),
        salary_expectation: personalDraft.salary_expectation.trim(),
        language: serializeCandidateLanguageForApi(personalDraft.language),
        rating: personalDraft.rating.trim(),
        bill_rate: personalDraft.bill_rate.trim(),
      };

      if (pendingPersonalSave && candidateId == null) {
        setPersonalSaveLoading(true);
        setPersonalSaveError(null);
        try {
          pendingPersonalSave.onSave(draftUpdates, {
            generate_IQ: args.generate_IQ,
          });
          applyPersonalSaveResult(draftUpdates);
        } catch (e: unknown) {
          const msg =
            e && typeof e === "object" && "message" in e
              ? String((e as { message: string }).message)
              : "Failed to save candidate details";
          setPersonalSaveError(msg);
        } finally {
          setPersonalSaveLoading(false);
        }
        return;
      }

      if (candidateId == null) {
        setPersonalSaveError("Candidate ID is missing.");
        return;
      }
      setPersonalSaveLoading(true);
      setPersonalSaveError(null);
      try {
        const payload: CandidatePersonalPayload = {
          ...draftUpdates,
          generate_IQ: args.generate_IQ,
        };
        await apiJson<unknown>(`/candidates/${candidateId}/personal`, {
          method: "PATCH",
          body: JSON.stringify({
            ...payload,
            bill_rate: payload.bill_rate ? Number(payload.bill_rate) : null,
          }),
        });

        applyPersonalSaveResult(draftUpdates);
        if (onPersonalSaved) {
          try {
            await onPersonalSaved();
            setPersonalOverrides({});
          } catch {
            // Keep local overrides if refresh fails; save already succeeded.
          }
        }
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to save candidate details";
        setPersonalSaveError(msg);
      } finally {
        setPersonalSaveLoading(false);
      }
    },
    [
      applyPersonalSaveResult,
      candidateId,
      onPersonalSaved,
      pendingPersonalSave,
      personalDraft,
    ],
  );

  const handlePersonalSaveClick = useCallback(() => {
    void savePersonal({ generate_IQ: pendingGenerateIq ?? false });
  }, [pendingGenerateIq, savePersonal]);

  const setDraftRatingFromStars = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(5, next));
    const normalized = Number(clamped.toFixed(1));
    const nextRating = String(normalized);
    setPersonalDraft((d) => ({ ...d, rating: nextRating }));
    pendingPersonalSave?.onRatingChange?.(nextRating);

    const baseline = (personalBaselineRating ?? "").trim();
    const changed = nextRating.trim() !== baseline;
    if (changed && pendingGenerateIq == null) {
      setGenerateIqModalOpen(true);
    }
  }, [pendingGenerateIq, pendingPersonalSave, personalBaselineRating]);

  const initials = getInitials(displayCandidate.name || "");
  const sourcedDateFormatted = formatSourcedDate(displayCandidate.createdAt);
  const displaySource = candidateSource ?? displayCandidate.source;
  const sourceBadgeLabel = formatCandidateSourceLabel(displaySource);
  const stageDisplayLabel = formatPipelineStageLabel(localStage);
  const subtitleParts = [
    displayJobTitle?.trim(),
    displayCandidate.seniority?.trim(),
    displayCandidate.address?.trim() &&
    displayCandidate.address !== "Empty"
      ? displayCandidate.address.trim()
      : undefined,
  ].filter(Boolean) as string[];
  const subtitleLine = subtitleParts.join(" · ");
  const linkedInHref = displayCandidate.linkedIn?.trim()
    ? displayCandidate.linkedIn.startsWith("http")
      ? displayCandidate.linkedIn
      : `https://${displayCandidate.linkedIn}`
    : "";
  const ratingLabel =
    displayRating > 0
      ? `${displayRating % 1 === 0 ? displayRating : displayRating.toFixed(1)} / 5`
      : null;
  const showJobSidebarCard =
    Boolean(displayJobTitle?.trim()) || !isReadOnlyViewer;
  const showVideoSidebarCard =
    !isReadOnlyViewer || candidateVideos.length > 0;
  const showMediaSidebarSection =
    showJobSidebarCard || showVideoSidebarCard;

  const sidebarContent = loading ? (
    <div className="candidate-details-aside__loading space-y-4 p-4">
      <div className="h-32 animate-pulse rounded-xl bg-[var(--bg-3)]" />
      <div className="h-24 animate-pulse rounded-xl bg-[var(--bg-3)]" />
      <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-3)]" />
    </div>
  ) : (
    <>
      <div className="candidate-profile-section">
        <button
          onClick={() => setDetailsExpanded((e) => !e)}
          className="flex w-full items-center justify-between text-left"
          type="button"
        >
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            Candidate details
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[var(--text-muted)]",
              detailsExpanded && "rotate-180",
            )}
          />
        </button>
        {detailsExpanded ? (
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="candidate-detail-row__label candidate-detail-row__label--upper shrink-0">
                Personal
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {detailsEditing ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        hydratePersonalDraft();
                        setDetailsEditing(false);
                      }}
                      disabled={personalSaveLoading}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handlePersonalSaveClick}
                      disabled={personalSaveLoading}
                    >
                      {personalSaveLoading ? "Saving…" : "Save"}
                    </Button>
                  </>
                ) : (candidateId == null && !pendingPersonalSave) ||
                  isCompanyScopedUser ||
                  publicView ? null : (
                  <button
                    type="button"
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-4)] hover:text-[var(--text-primary)]"
                    onClick={() => {
                      hydratePersonalDraft();
                      setDetailsEditing(true);
                    }}
                    aria-label="Edit personal details"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {personalSaveError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {personalSaveError}
              </div>
            ) : null}

            {detailsEditing ? (
              <div className="space-y-2">
                <RowEditable
                  label="Name"
                  value={personalDraft.name}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, name: v }))
                  }
                  placeholder="Full name"
                />
                <div className="flex items-center gap-2 pb-1">
                  <span className="text-[var(--text-muted)]">Rating:</span>
                  <EditableStarRating
                    value={Number.parseFloat(personalDraft.rating) || 0}
                    onChange={setDraftRatingFromStars}
                  />
                </div>
                <RowEditable
                  label="Email"
                  value={personalDraft.email}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, email: v }))
                  }
                  placeholder="Email"
                  type="email"
                />
                <RowEditable
                  label="Phone"
                  value={personalDraft.phone}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, phone: v }))
                  }
                  placeholder="Phone"
                  type="tel"
                />
                <RowEditable
                  label="LinkedIn"
                  value={personalDraft.linkedin}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, linkedin: v }))
                  }
                  placeholder="https://..."
                />
                <RowEditable
                  label="Address"
                  value={personalDraft.address}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, address: v }))
                  }
                  placeholder="City, Country"
                />
                <RowEditable
                  label="Seniority"
                  value={personalDraft.seniority}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, seniority: v }))
                  }
                  placeholder="senior"
                />
                <RowEditable
                  label="Salary Expectation"
                  value={personalDraft.salary_expectation}
                  onChange={(v) =>
                    setPersonalDraft((d) => ({ ...d, salary_expectation: v }))
                  }
                  placeholder="$120,000"
                />
                {candidateId != null ? (
                  <RowEditable
                    label="Bill Rate"
                    value={personalDraft.bill_rate}
                    onChange={(v) =>
                      setPersonalDraft((d) => ({
                        ...d,
                        bill_rate: v.replace(/\D/g, "").slice(0, 9),
                      }))
                    }
                    placeholder="85"
                    inputMode="numeric"
                  />
                ) : null}
                <CandidateLanguageEditor
                  value={personalDraft.language}
                  onChange={(language) =>
                    setPersonalDraft((d) => ({ ...d, language }))
                  }
                />
              </div>
            ) : (
              <>
                <Row
                  label="Name"
                  value={displayCandidate.name || "Empty"}
                />
                <Row
                  label="Email"
                  value={displayCandidate.email || "Empty"}
                />
                <Row
                  label="Phone"
                  value={displayCandidate.phone || "Empty"}
                />
                <Row
                  label="LinkedIn"
                  value={linkedInHref || "Empty"}
                  link={Boolean(linkedInHref)}
                />
                <Row
                  label="Address"
                  value={displayCandidate.address || "Empty"}
                />
                {displayCandidate.seniority ? (
                  <Row
                    label="Seniority"
                    value={displayCandidate.seniority}
                  />
                ) : null}
                <Row
                  label="Salary Expectation"
                  value={
                    displayCandidate.salaryExpectation?.trim()
                      ? String(displayCandidate.salaryExpectation)
                      : "Empty"
                  }
                />
                {candidateId != null ? (
                  <Row
                    label="Bill Rate"
                    value={
                      displayCandidate.billRate != null
                        ? `$${displayCandidate.billRate}`
                        : "Empty"
                    }
                  />
                ) : null}
                {displayCandidate.language &&
                displayCandidate.language.length > 0 ? (
                  <CandidateLanguageDisplay
                    label="Language"
                    entries={displayCandidate.language}
                  />
                ) : null}
              </>
            )}

            {displayCandidate.github ? (
              <Row
                label="GitHub"
                value={
                  displayCandidate.github.startsWith("http")
                    ? displayCandidate.github
                    : `https://github.com/${displayCandidate.github}`
                }
                link
              />
            ) : null}
            {displayCandidate.tags.length > 0 ? (
              <div>
                <span className="text-[var(--text-muted)]">Tags: </span>
                <span className="text-[var(--text-primary)]">
                  {displayCandidate.tags.join(", ")}
                </span>
              </div>
            ) : null}
            {displayCandidate.englishLevel ? (
              <Row
                label="English Level"
                value={displayCandidate.englishLevel}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {showMediaSidebarSection ? (
      <div className="candidate-profile-section space-y-3">
        {showJobSidebarCard ? (
          <div className="candidate-profile-card">
            <div className="font-semibold text-[var(--text-primary)]">
              {displayJobTitle || "—"}
            </div>
            {sourcedDateFormatted ? (
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                Sourced on {sourcedDateFormatted}
              </div>
            ) : null}
          </div>
        ) : null}
        {showVideoSidebarCard ? (
        <div
          ref={transcriptSectionRef}
          className={cn(
            "candidate-profile-card",
            transcriptSectionHighlight && "candidate-profile-card--highlight",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {isReadOnlyViewer ? "Interview recording" : "Interview Transcript"}
            </span>
            {!isReadOnlyViewer ? (
              <button
                type="button"
                onClick={() => setDriveImportOpen(true)}
                disabled={candidateId == null || recordingUploading}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-4)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Import from Drive
              </button>
            ) : null}
          </div>
          {!isReadOnlyViewer ? (
            <DriveImportModal
              open={driveImportOpen}
              onClose={() => setDriveImportOpen(false)}
              onImportTranscript={importDriveTranscript}
              onImportVideo={importDriveVideo}
            />
          ) : null}
          {!isReadOnlyViewer ? (
            <div className="mt-3">
              <div className="segmented-control segmented-control--equal">
                <button
                  type="button"
                  role="tab"
                  aria-selected={transcriptUploadTab === "file"}
                  data-active={transcriptUploadTab === "file"}
                  onClick={() => setTranscriptUploadTab("file")}
                  className="segmented-control__item"
                >
                  File
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={transcriptUploadTab === "video"}
                  data-active={transcriptUploadTab === "video"}
                  onClick={() => setTranscriptUploadTab("video")}
                  className="segmented-control__item"
                >
                  Video
                </button>
              </div>
            </div>
          ) : null}
          {transcriptContentTab === "file" ? (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center">
                  <input
                    type="file"
                    multiple
                    accept=".txt,.pdf,.doc,.docx,text/plain,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={(e) => {
                      const list = Array.from(e.target.files ?? []);
                      if (list.length === 0) return;
                      void handleTranscriptFileUpload(list);
                      e.currentTarget.value = "";
                    }}
                  />
                  <span className="cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--bg-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-4)]">
                    Upload file
                  </span>
                </label>
              </div>
              {uploadedTranscriptFiles.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {uploadedTranscriptFiles.slice(0, 5).map((f, idx) => (
                    <span
                      key={`${f.name}-${f.size}-${f.lastModified}-${idx}`}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-2)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
                      title={f.name}
                    >
                      <FileText className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                      <span className="max-w-[220px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedTranscriptFiles((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            if (next.length === 0) {
                              setRecordingFileName(null);
                              setTranscript("");
                            }
                            return next;
                          });
                        }}
                        className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-4)]"
                        aria-label="Remove file"
                        title="Remove"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              {transcriptUploadError ? (
                <p className="mt-2 text-xs text-rose-600">
                  {transcriptUploadError}
                </p>
              ) : null}
              {transcript.trim() ? (
                <Textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Paste the interview transcript here..."
                  rows={6}
                  className="mt-2"
                />
              ) : null}
              {candidateId == null ? (
                <p className="mt-2 text-xs text-amber-600">
                  Please save the candidate first to enable transcript actions.
                </p>
              ) : null}
              <Button
                size="sm"
                className="mt-2"
                onClick={handleGenerateOutcome}
                disabled={
                  (!transcript.trim() &&
                    uploadedTranscriptFiles.length === 0) ||
                  candidateId == null ||
                  transcriptionReviewLoading
                }
              >
                {transcriptionReviewLoading
                  ? "Generating..."
                  : "Generate Outcome"}
              </Button>
            </>
          ) : (
            <>
              {!isReadOnlyViewer ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center">
                      <input
                        type="file"
                        accept="audio/*,video/*"
                        className="hidden"
                        disabled={recordingUploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          void handleRecordingUpload(f);
                          e.currentTarget.value = "";
                        }}
                      />
                      <span
                        className={cn(
                          "cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--bg-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-4)]",
                          recordingUploading &&
                            "cursor-not-allowed opacity-60",
                        )}
                      >
                        {recordingUploading
                          ? "Uploading…"
                          : "Upload video recording"}
                      </span>
                    </label>
                    {recordingFileName ? (
                      <span className="truncate text-xs text-[var(--text-muted)]">
                        {recordingFileName}
                      </span>
                    ) : null}
                  </div>
                  {recordingUploadError ? (
                    <p className="mt-2 text-xs text-rose-600">
                      {recordingUploadError}
                    </p>
                  ) : null}
                  {candidateVideoUploadError ? (
                    <p className="mt-2 text-xs text-rose-600">
                      {candidateVideoUploadError}
                    </p>
                  ) : null}
                  {candidateVideoDeleteError ? (
                    <p className="mt-2 text-xs text-rose-600">
                      {candidateVideoDeleteError}
                    </p>
                  ) : null}
                </>
              ) : null}
              {isReadOnlyViewer ? (
                candidateVideos.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {candidateVideos.map((video, index) => (
                      <div
                        key={candidateVideoKey(video, index)}
                        className="rounded border border-[var(--border)] bg-[var(--bg-2)] px-2.5 py-2"
                      >
                        <video
                          className="candidate-video-player"
                          controls
                          preload="metadata"
                        >
                          <source
                            src={video.view_url}
                            {...(video.mime_type ? { type: video.mime_type } : {})}
                          />
                          Your browser does not support the video tag.
                        </video>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <a
                            href={video.view_url}
                            target="_blank"
                            rel="noreferrer"
                            className="min-w-0 truncate text-xs font-medium text-sky-400 hover:underline"
                            title={video.filename}
                          >
                            {video.filename}
                          </a>
                          {typeof video.size_bytes === "number" &&
                          Number.isFinite(video.size_bytes) &&
                          video.size_bytes > 0 ? (
                            <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                              {formatBytes(video.size_bytes)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                </div>
                ) : null
              ) : (
              <div className="mt-3 space-y-2">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  Candidate videos
                </div>
                {candidateVideosLoading ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Loading videos…
                  </p>
                ) : candidateVideos.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No videos uploaded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {candidateVideos.map((video, index) => (
                      <div
                        key={candidateVideoKey(video, index)}
                        className="rounded border border-[var(--border)] bg-[var(--bg-2)] px-2.5 py-2"
                      >
                        <video
                          className="candidate-video-player"
                          controls
                          preload="metadata"
                        >
                          <source
                            src={video.view_url}
                            {...(video.mime_type ? { type: video.mime_type } : {})}
                          />
                          Your browser does not support the video tag.
                        </video>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <a
                            href={video.view_url}
                            target="_blank"
                            rel="noreferrer"
                            className="min-w-0 truncate text-xs font-medium text-sky-400 hover:underline"
                            title={video.filename}
                          >
                            {video.filename}
                          </a>
                          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                            {formatBytes(video.size_bytes ?? 0)}
                          </span>
                        </div>
                        {!isCompanyScopedUser && typeof video.id === "number" ? (
                          <div className="mt-2 flex justify-end">
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              className="gap-1.5"
                              disabled={deletingVideoId === video.id}
                              onClick={() => {
                                const videoId = video.id;
                                if (typeof videoId !== "number") return;
                                void handleDeleteCandidateVideo(videoId);
                              }}
                              icon={
                                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              }
                            >
                              {deletingVideoId === video.id
                                ? "Deleting…"
                                : "Delete"}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}
            </>
          )}
        </div>
        ) : null}
      </div>
      ) : null}

    </>
  );

  return (
    <div className="candidate-details-view">
      <section className="card candidate-details-hero-card">
        {loading ? (
          <div className="candidate-details-hero__loading">
            <div className="h-20 w-20 animate-pulse rounded-full bg-[var(--bg-3)]" />
            <div className="flex-1 space-y-3">
              <div className="h-6 w-48 animate-pulse rounded bg-[var(--bg-3)]" />
              <div className="h-4 w-72 animate-pulse rounded bg-[var(--bg-3)]" />
            </div>
          </div>
        ) : (
          <div className="candidate-details-hero__inner">
            <div className="candidate-details-hero__main">
              <div
                className={cn(
                  "candidate-details-hero__avatar",
                  !profileImageUrl && "candidate-details-hero__avatar--brand",
                )}
              >
                <CandidateAvatarImg
                  src={profileImageUrl}
                  className="h-full w-full object-cover"
                  fallback={<span>{initials}</span>}
                />
              </div>
              <div className="candidate-details-hero__info">
                <div className="candidate-details-hero__badges">
                  {sourceBadgeLabel && !isCompanyScopedUser ? (
                    <span className="candidate-details-badge candidate-details-badge--source">
                      {sourceBadgeLabel}
                    </span>
                  ) : null}
                  {stageTimeLabel ? (
                    <span className="candidate-details-hero__stage-time">
                      {stageTimeLabel} in this stage
                    </span>
                  ) : null}
                </div>
                <h1 className="candidate-details-hero__name">
                  {displayCandidate.name || "—"}
                  <span className="accent-dot" aria-hidden />
                </h1>
                {subtitleLine ? (
                  <p className="candidate-details-hero__subtitle">{subtitleLine}</p>
                ) : null}
                <div className="candidate-details-hero__rating">
                  <RatingStars
                    rating={displayRating}
                    colorVariant={displayCandidate.ratingColor}
                  />
                  {ratingLabel ? (
                    <span className="candidate-details-hero__rating-label">
                      {ratingLabel}
                      <span className="text-[var(--text-muted)]">
                        {" "}
                        · Recruiter rating
                      </span>
                    </span>
                  ) : publicView || isCompanyScopedUser ? null : (
                    <button
                      type="button"
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      onClick={() => {
                        if (candidateId == null) return;
                        hydratePersonalDraft();
                        setDetailsEditing(true);
                        setDetailsExpanded(true);
                      }}
                    >
                      Add review
                    </button>
                  )}
                </div>
                <div className="candidate-details-hero__contacts">
                  {displayCandidate.email ? (
                    <a
                      href={`mailto:${displayCandidate.email}`}
                      className="candidate-details-contact"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {displayCandidate.email}
                    </a>
                  ) : null}
                  {displayCandidate.phone ? (
                    <a
                      href={`tel:${displayCandidate.phone}`}
                      className="candidate-details-contact"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {displayCandidate.phone}
                    </a>
                  ) : null}
                  {linkedInHref ? (
                    <a
                      href={linkedInHref}
                      target="_blank"
                      rel="noreferrer"
                      className="candidate-details-contact candidate-details-contact--link"
                    >
                      LinkedIn
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="candidate-details-hero__center">
              {showDeleteFromJob || showShareCandidate || showPrepSheetAction ? (
                <div className="candidate-details-hero__actions">
                  {showPrepSheetAction ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<ClipboardList className="h-4 w-4" aria-hidden />}
                      onClick={openPrepSheetModal}
                    >
                      Prep sheet
                    </Button>
                  ) : null}
                  {showShareCandidate ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Share2 className="h-4 w-4" aria-hidden />}
                      onClick={() => setShareModalOpen(true)}
                      aria-label="Share candidate"
                    >
                      Share
                    </Button>
                  ) : null}
                  {showDeleteFromJob ? (
                    <DeleteCandidateFromJobButton
                      candidateId={candidateId}
                      jobId={resolvedJobIdNum}
                      candidateName={displayCandidate.name}
                      onDeleted={onDeletedFromJob}
                    />
                  ) : null}
                </div>
              ) : null}
              {isTerminalApplicationStatus(localApplicationStatus) &&
              (localRejectionReason || localRejectedAt) ? (
                <div className="candidate-details-hero__rejection-box">
                  {localRejectionReason ? (
                    <div className="candidate-details-hero__rejection-line">
                      <span className="candidate-details-hero__rejection-label">
                        Rejection reason
                      </span>
                      <span className="candidate-details-hero__rejection-value">
                        {localRejectionReason}
                      </span>
                    </div>
                  ) : null}
                  {localRejectedAt ? (
                    <div className="candidate-details-hero__rejection-line">
                      <span className="candidate-details-hero__rejection-label">
                        Rejected on
                      </span>
                      <span className="candidate-details-hero__rejection-value">
                        {formatSourcedDate(localRejectedAt)}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <aside className="candidate-details-hero__aside">
              <div className="candidate-details-hero__aside-block">
                <div className="eyebrow">Applied for</div>
                {canOpenAppliedJobOnKanban ? (
                  <button
                    type="button"
                    className="candidate-details-hero__applied-box candidate-details-hero__applied-box--link"
                    onClick={openAppliedJobOnKanban}
                    title="Open job on Kanban board"
                  >
                    <div className="candidate-details-hero__applied-title">
                      {displayJobTitle || "—"}
                    </div>
                    {companyName ? (
                      <div className="candidate-details-hero__applied-meta">
                        {companyName}
                      </div>
                    ) : null}
                  </button>
                ) : (
                  <div className="candidate-details-hero__applied-box">
                    <div className="candidate-details-hero__applied-title">
                      {displayJobTitle || "—"}
                    </div>
                    {companyName ? (
                      <div className="candidate-details-hero__applied-meta">
                        {companyName}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
              {!publicView ? (
              <div className="candidate-details-hero__aside-block">
                <div className="eyebrow">Stage</div>
                {isCompanyScopedUser ? (
                  <div className="candidate-details-hero__applied-box">
                    <div className="candidate-details-hero__applied-title">
                      {stageDisplayLabel}
                    </div>
                  </div>
                ) : (
                  <Select
                    className="candidate-details-hero__stage-select w-full"
                    value={
                      isKnownPipelineStageId(localStage)
                        ? normalizePipelineStageId(localStage)
                        : localStage || "inbox"
                    }
                    disabled={!canUpdateStage || stageUpdating}
                    onChange={handleHeroStageChange}
                  >
                    {PIPELINE_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                    {localStage && !isKnownPipelineStageId(localStage) ? (
                      <option value={localStage}>
                        {formatPipelineStageLabel(localStage)}
                      </option>
                    ) : null}
                  </Select>
                )}
              </div>
              ) : null}
              <div className="candidate-details-hero__aside-block">
                <div className="eyebrow">Application</div>
                {applicationStatusError ? (
                  <p
                    className="candidate-details-hero__restore-error"
                    role="alert"
                  >
                    {applicationStatusError}
                  </p>
                ) : null}
                <div className="candidate-details-hero__applied-box candidate-details-hero__application-box">
                  {canUpdateApplicationStatus ? (
                    <div className="candidate-application-status-dropdown">
                      <select
                        className={cn(
                          "candidate-application-status-dropdown__select",
                          "candidate-application-status-pill",
                          applicationStatusPillModifier(localApplicationStatus),
                          applicationStatusUpdating &&
                            "candidate-application-status-dropdown__select--loading",
                        )}
                        value={applicationStatusSelectValue}
                        disabled={
                          applicationStatusUpdating ||
                          stageUpdating ||
                          rejectSubmitting
                        }
                        onChange={(e) => void handleApplicationStatusChange(e)}
                        aria-label="Application status"
                      >
                        {applicationStatusSelectOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={14}
                        className="candidate-application-status-dropdown__chevron"
                        aria-hidden
                      />
                    </div>
                  ) : (
                    <span
                      className={cn(
                        "candidate-application-status-pill",
                        applicationStatusPillModifier(localApplicationStatus),
                      )}
                    >
                      {applicationStatusLabel}
                    </span>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </section>

      {hasRightPanel ? (
        <>
          <div className="candidate-profile-tabs-bar">
            <div
              className="segmented-control"
              role="tablist"
              aria-label="Candidate profile sections"
            >
              {visibleTabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === t.id}
                    data-active={activeTab === t.id}
                    onClick={() => setActiveTab(t.id)}
                    className="segmented-control__item"
                  >
                    <Icon
                      className="segmented-control__item-icon"
                      aria-hidden
                    />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={cn(
              "candidate-details-body",
              shouldShowCommentsOnlyPanel &&
                !showCandidateAside &&
                "candidate-details-body--single",
            )}
          >
            <div
              className={cn(
                "candidate-profile-content p-4",
                activeTab === "messages" || activeTab === "comments"
                  ? "overflow-hidden"
                  : "overflow-y-auto",
              )}
            >
              {loading ? (
                  <div className="space-y-4 p-4">
                    <div className="h-5 w-40 animate-pulse rounded bg-[var(--bg-3)]" />
                    <div className="h-24 animate-pulse rounded-xl bg-[var(--bg-3)]" />
                    <div className="h-20 animate-pulse rounded-xl bg-[var(--bg-3)]" />
                  </div>
                ) : (
                  <>
                  {activeTab === "evaluation" && (
                    <CandidateEvaluationTab
                      candidateId={candidateId}
                      jobId={resolvedJobIdNum}
                      canEdit={canUpdateEvaluation && resolvedJobIdNum != null}
                      displayRating={displayRating}
                      ratingColor={displayCandidate.ratingColor}
                      structuredEvaluation={evalData}
                      evaluationHtml={candidate.evaluationText ?? ""}
                      onUpdated={(nextHtml) => onEvaluationUpdated?.(nextHtml)}
                    />
                  )}

                  {activeTab === "interview-questions" && (
                    <CandidateInterviewQuestionsTab
                      candidateId={candidateId}
                      jobId={resolvedJobIdNum}
                      canEdit={canUpdateEvaluation && resolvedJobIdNum != null}
                      displayJobTitle={displayJobTitle}
                      rawQuestions={
                        candidate.interviewQuestionsByLevel ??
                        candidate.interviewQuestions ??
                        []
                      }
                      onUpdated={(nextQuestions) =>
                        onInterviewQuestionsUpdated?.(nextQuestions)
                      }
                    />
                  )}

                  {activeTab === "messages" && (
                    <div className="flex h-full min-h-0 w-full flex-col gap-4">
                      <div className="candidate-messages-header flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="candidate-messages-header__title">
                            Messages
                          </div>
                          <div className="candidate-messages-header__subtitle">
                            {messageChannel === "linkedin"
                              ? `LinkedIn conversation with ${candidate.name || "candidate"}`
                              : `Conversation history with ${candidate.name || "candidate"}`}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {!publicView ? (
                            <>
                          <div
                            className="segmented-control candidate-message-channel-tabs"
                            role="tablist"
                            aria-label="Message channel"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={messageChannel === "email"}
                              data-active={messageChannel === "email"}
                              className="segmented-control__item"
                              onClick={() => {
                                setMessageChannel("email");
                                setEmailSendError(null);
                                setEmailSendSuccess(false);
                              }}
                            >
                              Email
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={messageChannel === "linkedin"}
                              data-active={messageChannel === "linkedin"}
                              className="segmented-control__item"
                              disabled={!linkedInOutreachAvailable}
                              onClick={() => {
                                setMessageChannel("linkedin");
                                setSelectedPrepSheetForMessage(null);
                                setEmailAttachments([]);
                                setEmailSendError(null);
                                setEmailSendSuccess(false);
                              }}
                            >
                              LinkedIn
                            </button>
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            className="candidate-messages-action-btn candidate-messages-action-btn--prep"
                            onClick={openPrepSheetModal}
                          >
                            Prep sheet
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setSendOfferModalOpen(true)}
                          >
                            Offer
                          </Button>
                            </>
                          ) : null}
                        </div>
                      </div>

                      {!publicView && !canComposeEmail && messageChannel === "email" ? (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                          Candidate email is missing.
                        </div>
                      ) : null}
                      {!publicView &&
                      messageChannel === "linkedin" &&
                      !linkedInOutreachReady ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                          LinkedIn outreach is unavailable
                          {linkedInOutreachMissingFields.length > 0
                            ? `: missing ${linkedInOutreachMissingFields.join(", ")}.`
                            : "."}
                        </div>
                      ) : null}
                      {!publicView &&
                      messageChannel === "linkedin" &&
                      linkedInOutreachReady &&
                      linkedinCookieExpired === true ? (
                        <div className="cookie-expired-banner">
                          LinkedIn cookie expired. Update it from the extension
                          to send messages.
                          {linkedinCookieMessage?.trim()
                            ? ` ${linkedinCookieMessage.trim()}`
                            : ""}
                        </div>
                      ) : null}

                      <div className="candidate-messages-panel flex min-h-0 flex-1 flex-col overflow-hidden">
                        <div
                          className="candidate-messages-thread"
                          ref={messagesThreadRef}
                        >
                          {messageChannel === "linkedin" ? (
                            linkedinMessagesLoading ? (
                              <div className="space-y-3">
                                <div className="ml-auto h-16 w-3/4 animate-pulse rounded-2xl bg-slate-100" />
                                <div className="h-16 w-2/3 animate-pulse rounded-2xl bg-slate-100" />
                                <div className="ml-auto h-20 w-4/5 animate-pulse rounded-2xl bg-slate-100" />
                              </div>
                            ) : linkedinMessagesError ? (
                              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                                {linkedinMessagesError}
                              </div>
                            ) : linkedinMessages.length === 0 ? (
                              <div className="candidate-messages-empty">
                                <p className="candidate-messages-empty__title">
                                  No LinkedIn messages yet
                                </p>
                                {!publicView ? (
                                  <p className="candidate-messages-empty__hint">
                                    Write a LinkedIn message below to start.
                                  </p>
                                ) : null}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {[...linkedinMessages]
                                  .sort((a, b) => {
                                    const aTime = a.createdAt
                                      ? new Date(a.createdAt).getTime()
                                      : 0;
                                    const bTime = b.createdAt
                                      ? new Date(b.createdAt).getTime()
                                      : 0;
                                    return aTime - bTime;
                                  })
                                  .map((log) => {
                                    const kind = linkedInOutreachBubbleKind(log);
                                    const isReceived = kind === "received";
                                    const statusLabel =
                                      formatLinkedInOutreachStatus(log);
                                    const align = isReceived
                                      ? "justify-start"
                                      : "justify-end";
                                    const bubble =
                                      kind === "received"
                                        ? "candidate-message-bubble--theirs"
                                        : kind === "error"
                                          ? "candidate-message-bubble--error"
                                          : kind === "pending"
                                            ? "candidate-message-bubble--scheduled"
                                            : "candidate-message-bubble--mine";
                                    return (
                                      <div
                                        key={log.id}
                                        className={cn("flex", align)}
                                      >
                                        <div
                                          className={cn(
                                            "max-w-[min(560px,85%)] rounded-2xl border px-3.5 py-2.5 shadow-sm",
                                            bubble,
                                          )}
                                        >
                                          <div className="whitespace-pre-wrap text-sm leading-relaxed">
                                            {dedupeLeadingGreetingLines(log.body)}
                                          </div>
                                          <div
                                            className={cn(
                                              "candidate-message-bubble__meta mt-2 flex flex-wrap items-center gap-2 text-[11px]",
                                              isReceived
                                                ? "justify-start"
                                                : "justify-end",
                                            )}
                                          >
                                            {log.sentByName ? (
                                              <>
                                                <span>{log.sentByName}</span>
                                                <span aria-hidden>·</span>
                                              </>
                                            ) : null}
                                            {kind === "pending" ? (
                                              <Loader2
                                                className="candidate-message-bubble__spinner h-3 w-3"
                                                aria-hidden
                                              />
                                            ) : null}
                                            {statusLabel ? (
                                              kind === "error" && log.error ? (
                                                <span
                                                  className="candidate-message-status"
                                                  tabIndex={0}
                                                  title={log.error}
                                                >
                                                  {statusLabel}
                                                  <span
                                                    className="candidate-message-status__tip"
                                                    role="tooltip"
                                                  >
                                                    {log.error}
                                                  </span>
                                                </span>
                                              ) : (
                                                <span className="uppercase tracking-wide">
                                                  {statusLabel}
                                                </span>
                                              )
                                            ) : null}
                                            {log.createdAt ? (
                                              <>
                                                <span aria-hidden>·</span>
                                                <span>
                                                  {formatLocalDateTime(log.createdAt)}
                                                </span>
                                              </>
                                            ) : null}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            )
                          ) : emailLogsLoading ? (
                            <div className="space-y-3">
                              <div className="ml-auto h-16 w-3/4 animate-pulse rounded-2xl bg-slate-100" />
                              <div className="h-16 w-2/3 animate-pulse rounded-2xl bg-slate-100" />
                              <div className="ml-auto h-20 w-4/5 animate-pulse rounded-2xl bg-slate-100" />
                            </div>
                          ) : emailLogsError ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                              {emailLogsError}
                            </div>
                          ) : emailLogs.length === 0 ? (
                            <div className="candidate-messages-empty">
                              <p className="candidate-messages-empty__title">
                                No messages yet
                              </p>
                              {!publicView ? (
                                <p className="candidate-messages-empty__hint">
                                  Write a message below to start.
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {[...emailLogs]
                                .sort(
                                  (a, b) =>
                                    new Date(a.created_at).getTime() -
                                    new Date(b.created_at).getTime(),
                                )
                                .map((log) => {
                                  const isReceived =
                                    (log.status ?? "")
                                      .trim()
                                      .toLowerCase() === "received";
                                  const align = isReceived
                                    ? "justify-start"
                                    : "justify-end";
                                  const bubble = isReceived
                                    ? "candidate-message-bubble--theirs"
                                    : "candidate-message-bubble--mine";
                                  const attachments = emailLogAttachments(log);
                                  return (
                                    <div key={log.id} className={cn("flex", align)}>
                                      <div
                                        className={cn(
                                          "max-w-[min(560px,85%)] rounded-2xl border px-3.5 py-2.5 shadow-sm",
                                          bubble,
                                        )}
                                      >
                                        {log.subject ? (
                                          <div className="text-xs font-semibold opacity-95">
                                            {log.subject}
                                          </div>
                                        ) : null}
                                        {log.body ? (
                                          <div
                                            className={cn(
                                              "whitespace-pre-wrap text-sm leading-relaxed",
                                              log.subject ? "mt-1" : "",
                                            )}
                                          >
                                            {log.body}
                                          </div>
                                        ) : null}
                                        {attachments.length > 0 ? (
                                          <div
                                            className={cn(
                                              "space-y-2",
                                              log.subject || log.body ? "mt-2" : "",
                                            )}
                                          >
                                            {attachments.map((attachment, idx) => (
                                              <a
                                                key={`${log.id}-att-${idx}`}
                                                className="candidate-message-attachment"
                                                href={attachment.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                              >
                                                <FileText
                                                  className="candidate-message-attachment__icon"
                                                  aria-hidden
                                                />
                                                <span className="candidate-message-attachment__name">
                                                  {attachment.filename}
                                                </span>
                                                <ExternalLink
                                                  className="candidate-message-attachment__open"
                                                  aria-hidden
                                                />
                                              </a>
                                            ))}
                                          </div>
                                        ) : null}
                                        <div
                                          className={cn(
                                            "candidate-message-bubble__meta mt-2 flex flex-wrap items-center gap-2 text-[11px]",
                                            isReceived
                                              ? "justify-start"
                                              : "justify-end",
                                          )}
                                        >
                                          {log.sent_by_name ? (
                                            <>
                                              <span>{log.sent_by_name}</span>
                                              <span aria-hidden>·</span>
                                            </>
                                          ) : null}
                                          <span className="uppercase tracking-wide">
                                            {log.status || "unknown"}
                                          </span>
                                          <span aria-hidden>·</span>
                                          <span>
                                            {formatLocalDateTime(log.created_at)}
                                          </span>
                                        </div>
                                        {log.error ? (
                                          <div className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                                            {log.error}
                                          </div>
                                        ) : null}
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>

                        {!publicView ? (
                        <div className="candidate-messages-composer">
                          <div className="candidate-messages-composer__toolbar">
                            <div
                              className="segmented-control candidate-message-template-tabs"
                              role="tablist"
                              aria-label="Message templates"
                            >
                              {MESSAGE_TEMPLATES.map((t) => {
                                const isActive = selectedTemplateId === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    data-active={isActive}
                                    className="segmented-control__item"
                                    onClick={() => {
                                      setSelectedTemplateId(t.id);
                                      setMessageBody(
                                        t.body({
                                          name: candidate.name || "there",
                                          jobTitle: displayJobTitle,
                                        }),
                                      );
                                      setSelectedPrepSheetForMessage(null);
                                      setEmailSendError(null);
                                      setEmailSendSuccess(false);
                                    }}
                                  >
                                    {t.label}
                                  </button>
                                );
                              })}
                            </div>
                            {messageChannel === "email" ? (
                              <div className="candidate-messages-composer__toolbar-end">
                                <input
                                  ref={emailAttachmentInputRef}
                                  type="file"
                                  multiple
                                  accept=".pdf,.docx,.txt,.png,.jpeg,.jpg,image/png,image/jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                                  className="sr-only"
                                  aria-hidden
                                  onChange={(e) => {
                                    const files = Array.from(e.target.files ?? []);
                                    if (!files.length) return;
                                    const invalid = files
                                      .map((f) => validateEmailAttachment(f))
                                      .find(Boolean);
                                    if (invalid) {
                                      setEmailSendError(String(invalid));
                                      setEmailSendSuccess(false);
                                      if (emailAttachmentInputRef.current) {
                                        emailAttachmentInputRef.current.value = "";
                                      }
                                      return;
                                    }
                                    setEmailAttachments((prev) => [...prev, ...files]);
                                    setEmailSendError(null);
                                    setEmailSendSuccess(false);
                                    if (emailAttachmentInputRef.current) {
                                      emailAttachmentInputRef.current.value = "";
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="candidate-messages-composer__prep-btn"
                                  disabled={
                                    !displayCandidateEmail ||
                                    emailSendLoading ||
                                    candidateId == null
                                  }
                                  onClick={() => emailAttachmentInputRef.current?.click()}
                                >
                                  <Paperclip className="h-3.5 w-3.5" aria-hidden />
                                  Attach file
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="candidate-messages-composer__prep-btn"
                                  disabled={!displayCandidateEmail || emailSendLoading}
                                  onClick={openSendPrepSheetModal}
                                >
                                  <ClipboardList className="h-3.5 w-3.5" aria-hidden />
                                  Send prepsheet
                                </Button>
                              </div>
                            ) : null}
                          </div>

                          {messageChannel === "email" &&
                          (selectedPrepSheetForMessage || emailAttachments.length > 0) ? (
                            <div className="candidate-messages-composer__attachments">
                              {selectedPrepSheetForMessage ? (
                                <div className="candidate-messages-composer__attachment">
                                  <FileText
                                    className="candidate-messages-composer__attachment-icon"
                                    aria-hidden
                                  />
                                  <span className="candidate-messages-composer__attachment-name">
                                    {prepSheetDocxFileName(selectedPrepSheetForMessage)}
                                  </span>
                                  <span className="candidate-messages-composer__attachment-note">
                                    Will be sent as DOCX
                                  </span>
                                  <button
                                    type="button"
                                    className="candidate-messages-composer__attachment-clear"
                                    onClick={handleClearPrepSheetAttachment}
                                    aria-label="Remove prep sheet attachment"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                </div>
                              ) : null}
                              {emailAttachments.map((file, idx) => (
                                <span
                                  key={`${file.name}:${file.size}:${idx}`}
                                  className="candidate-messages-composer__attachment-chip"
                                >
                                  <Paperclip
                                    className="candidate-messages-composer__attachment-chip-icon"
                                    aria-hidden
                                  />
                                  <span className="candidate-messages-composer__attachment-chip-name">
                                    {file.name}
                                  </span>
                                  <button
                                    type="button"
                                    className="candidate-messages-composer__attachment-chip-remove"
                                    disabled={emailSendLoading}
                                    onClick={() => {
                                      setEmailAttachments((prev) =>
                                        prev.filter((_, i) => i !== idx),
                                      );
                                    }}
                                    aria-label={`Remove ${file.name}`}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <div className="mt-3 grid grid-cols-1 gap-2">
                            <div className="flex items-end gap-2">
                              <Textarea
                                value={messageBody}
                                onChange={(e) => {
                                  setMessageBody(e.target.value);
                                  setEmailSendSuccess(false);
                                }}
                                placeholder={
                                  messageChannel === "linkedin"
                                    ? "Write a LinkedIn message to candidate"
                                    : "Write a message to candidate"
                                }
                                rows={6}
                                className="candidate-messages-composer__textarea"
                                disabled={emailSendLoading || !canComposeMessage}
                              />
                              <Button
                                type="button"
                                className="shrink-0"
                                disabled={
                                  emailSendLoading ||
                                  linkedinCookieChecking ||
                                  !canComposeMessage ||
                                  (!messageBody.trim() &&
                                    (messageChannel === "linkedin" ||
                                      (!selectedPrepSheetForMessage &&
                                        emailAttachments.length === 0)))
                                }
                                onClick={handleSendMessage}
                              >
                                <Send className="h-3.5 w-3.5" />
                                {emailSendLoading
                                  ? messageChannel === "linkedin"
                                    ? "Scheduling…"
                                    : "Sending…"
                                  : linkedinCookieChecking &&
                                      messageChannel === "linkedin"
                                    ? "Checking…"
                                    : messageChannel === "linkedin"
                                      ? "Schedule on LinkedIn"
                                      : "Send"}
                              </Button>
                            </div>
                          </div>

                          {emailSendError ? (
                            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                              {emailSendError}
                            </div>
                          ) : null}
                          {emailSendSuccess ? (
                            <div
                              className={
                                messageChannel === "linkedin"
                                  ? "candidate-message-notice"
                                  : "candidate-message-notice candidate-message-notice--sent"
                              }
                            >
                              {messageChannel === "linkedin"
                                ? linkedinSendNotice ||
                                  "LinkedIn message scheduled."
                                : "Message sent."}
                            </div>
                          ) : null}
                        </div>
                        ) : null}
                      </div>

                      {!publicView &&
                      candidateId == null &&
                      messageChannel === "email" ? (
                        <p className="text-xs text-amber-600">
                          Please save the candidate first to load message
                          history.
                        </p>
                      ) : null}
                    </div>
                  )}

                  {activeTab === "comments" && (
                    <div className="flex h-full min-h-0 flex-col gap-3">
                      <div className="candidate-messages-panel flex min-h-0 flex-1 flex-col overflow-hidden">
                        <div className="candidate-messages-thread">
                          {allCommentEntries.length === 0 ? (
                            <div className="rounded-xl border border-slate-200/80 bg-[var(--bg-2)] p-6 text-center">
                              <p className="text-sm font-medium text-slate-700">
                                No comments yet
                              </p>
                              {!publicView ? (
                                <p className="mt-1 text-xs text-slate-500">
                                  Write a comment below to start.
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {allCommentEntries.map((entry) => {
                                const COMMENT_PREVIEW_CHARS = 280;
                                const fullHtml = entry.text ?? "";
                                const fullPlain = stripHtmlToText(fullHtml);
                                const isLong = fullPlain.length > COMMENT_PREVIEW_CHARS;
                                const isExpanded = Boolean(expandedCommentIds[entry.id]);
                                const showHtml =
                                  looksLikeCommentHtml(fullHtml) &&
                                  (!isLong || isExpanded);
                                const plainPreview =
                                  !isLong || isExpanded
                                    ? fullPlain
                                    : `${fullPlain.slice(0, COMMENT_PREVIEW_CHARS).trimEnd()}…`;
                                const savedCommentId =
                                  entry.source === "Comment" &&
                                  typeof (entry as unknown as { commentId?: unknown }).commentId ===
                                    "string"
                                    ? String(
                                        (entry as unknown as { commentId?: string }).commentId ??
                                          "",
                                      ).trim() || null
                                    : null;
                                const isEditableSavedComment =
                                  canChooseCommentType &&
                                  !isCompanyScopedUser &&
                                  savedCommentId != null;
                                const entryCommentType =
                                  (entry as unknown as { commentType?: CommentType }).commentType ??
                                  "public";
                                const isEditing =
                                  savedCommentId != null && editingCommentId === savedCommentId;
                                const align = entry.isMine ? "justify-end" : "justify-start";
                                const bubble = entry.isMine
                                  ? "candidate-message-bubble--mine"
                                  : "candidate-message-bubble--theirs";
                                const editIconBtnClass = entry.isMine
                                  ? "rounded-md bg-white/15 p-1 text-white/90 hover:bg-white/25 hover:text-white"
                                  : "rounded-md p-1 text-[var(--text-muted)] opacity-90 hover:bg-[var(--bg-4)] hover:text-[var(--text-primary)] hover:opacity-100";
                                const deleteIconBtnClass = entry.isMine
                                  ? "rounded-md bg-rose-500/15 p-1 text-white/90 hover:bg-rose-500/25 hover:text-white"
                                  : "rounded-md p-1 text-rose-600 opacity-90 hover:bg-rose-500/10 hover:text-rose-700 hover:opacity-100";
                                const sourceTagClass =
                                  entry.sourceTag === "Trigger"
                                    ? "comment-source-tag comment-source-tag--trigger"
                                    : entry.sourceTag === "Internal"
                                      ? "comment-source-tag comment-source-tag--internal"
                                      : entry.sourceTag === "Public"
                                        ? "comment-source-tag comment-source-tag--public"
                                        : "comment-source-tag comment-source-tag--default";
                                return (
                                  <div key={entry.id} className={cn("flex min-w-0", align)}>
                                    <div
                                      className={cn(
                                        "relative w-full max-w-[min(560px,85%)] min-w-0 overflow-hidden rounded-2xl border px-3.5 py-2.5 shadow-sm",
                                        bubble,
                                      )}
                                    >
                                      {isEditableSavedComment && !isEditing ? (
                                        <div className="absolute right-2 top-2 flex items-center gap-1">
                                          <button
                                            type="button"
                                            className={editIconBtnClass}
                                            aria-label="Edit comment"
                                            onClick={() => {
                                              if (!savedCommentId) return;
                                              beginEditComment({
                                                commentId: savedCommentId,
                                                body: fullHtml,
                                                type: entryCommentType,
                                              });
                                            }}
                                          >
                                            <Pencil className="h-4 w-4" aria-hidden />
                                          </button>
                                          <button
                                            type="button"
                                            className={deleteIconBtnClass}
                                            aria-label="Delete comment"
                                            onClick={() => {
                                              if (candidateId == null || !savedCommentId) return;
                                              setCommentEditError(null);
                                              setDeleteCommentTarget({
                                                candidateId,
                                                commentId: savedCommentId,
                                                preview: fullPlain || fullHtml,
                                              });
                                              setDeleteCommentModalOpen(true);
                                            }}
                                          >
                                            <Trash2 className="h-4 w-4" aria-hidden />
                                          </button>
                                        </div>
                                      ) : null}
                                      <div className="text-sm leading-relaxed">
                                        {isEditing ? (
                                          <div className="space-y-2">
                                            {canChooseCommentType ? (
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-medium opacity-80">
                                                  Type
                                                </span>
                                                <div
                                                  className="segmented-control"
                                                  role="group"
                                                  aria-label="Edit comment type"
                                                >
                                                  <button
                                                    type="button"
                                                    className="segmented-control__item"
                                                    data-active={editingCommentType === "public"}
                                                    onClick={() =>
                                                      setEditingCommentType("public")
                                                    }
                                                  >
                                                    Public
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="segmented-control__item"
                                                    data-active={editingCommentType === "internal"}
                                                    onClick={() =>
                                                      setEditingCommentType("internal")
                                                    }
                                                  >
                                                    Internal
                                                  </button>
                                                </div>
                                              </div>
                                            ) : null}
                                            <div className="form-rich-editor candidate-comment-editor overflow-hidden">
                                              <RichTextEditor
                                                value={editingCommentBody}
                                                onChange={setEditingCommentBody}
                                                placeholder="Edit comment"
                                                bodyClassName="candidate-comment-editor__body min-h-[96px]"
                                              />
                                            </div>
                                            <div className="flex items-center justify-end gap-2">
                                              <button
                                                type="button"
                                                className="text-xs font-semibold underline underline-offset-2 opacity-90 hover:opacity-100"
                                                onClick={cancelEditComment}
                                                disabled={commentEditLoading}
                                              >
                                                Cancel
                                              </button>
                                              <button
                                                type="button"
                                                className="text-xs font-semibold underline underline-offset-2 opacity-90 hover:opacity-100"
                                                onClick={() => {
                                                  if (candidateId == null || savedCommentId == null)
                                                    return;
                                                  void handleUpdateComment({
                                                    candidateId,
                                                    commentId: savedCommentId,
                                                    nextBody: editingCommentBody,
                                                    nextType: editingCommentType,
                                                    prevBody: fullHtml,
                                                    prevType: entryCommentType,
                                                  });
                                                }}
                                                disabled={commentEditLoading}
                                              >
                                                {commentEditLoading ? "Saving…" : "Save"}
                                              </button>
                                            </div>
                                            {commentEditError ? (
                                              <div className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700">
                                                {commentEditError}
                                              </div>
                                            ) : null}
                                          </div>
                                        ) : (
                                          <>
                                            {fullPlain || showHtml ? (
                                              showHtml ? (
                                                <div
                                                  className="candidate-comment-html"
                                                  dangerouslySetInnerHTML={{ __html: fullHtml }}
                                                />
                                              ) : (
                                                <div className="whitespace-pre-wrap">
                                                  {plainPreview}
                                                </div>
                                              )
                                            ) : null}
                                            {Array.isArray(
                                              (entry as unknown as { attachments?: unknown })
                                                .attachments,
                                            ) &&
                                            (
                                              (entry as unknown as {
                                                attachments?: Array<{
                                                  gcs_url: string;
                                                  signed_url?: string;
                                                  filename?: string;
                                                  content_type?: string;
                                                }>;
                                              }).attachments?.length ?? 0
                                            ) > 0 ? (
                                              <div className="mt-2 min-w-0 space-y-2">
                                                {(entry as unknown as {
                                                  attachments: Array<{
                                                    gcs_url: string;
                                                    signed_url?: string;
                                                    filename?: string;
                                                    content_type?: string;
                                                  }>;
                                                }).attachments.map((att, i) => {
                                                  const href = commentAttachmentHref(att);
                                                  const name = commentAttachmentDisplayName(att);
                                                  const isImg = isImageAttachment(att);
                                                  return (
                                                    <a
                                                      key={`${att.gcs_url}:${i}`}
                                                      href={href}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      title={name}
                                                      className={cn(
                                                        "candidate-message-attachment",
                                                        isImg &&
                                                          "candidate-message-attachment--with-preview",
                                                      )}
                                                    >
                                                      <div className="flex min-w-0 items-center gap-2">
                                                        <Paperclip
                                                          className="candidate-message-attachment__icon"
                                                          aria-hidden
                                                        />
                                                        <span className="candidate-message-attachment__name">
                                                          {name}
                                                        </span>
                                                        <ExternalLink
                                                          className="candidate-message-attachment__open"
                                                          aria-hidden
                                                        />
                                                      </div>
                                                      {isImg ? (
                                                        <img
                                                          src={href}
                                                          alt={name}
                                                          className={cn(
                                                            "mt-2 max-h-48 w-full rounded-lg border object-contain",
                                                            entry.isMine
                                                              ? "border-white/20 bg-white/10"
                                                              : "border-[var(--border-subtle)] bg-[var(--bg-1)]",
                                                          )}
                                                          loading="lazy"
                                                        />
                                                      ) : null}
                                                    </a>
                                                  );
                                                })}
                                              </div>
                                            ) : null}
                                            {isLong ? (
                                              <>
                                                {" "}
                                                <button
                                                  type="button"
                                                  className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 opacity-90 hover:opacity-100"
                                                  onClick={() => toggleExpandedComment(entry.id)}
                                                >
                                                  {isExpanded ? "See less" : "See more"}
                                                </button>
                                              </>
                                            ) : null}
                                          </>
                                        )}
                                      </div>
                                      <div className="candidate-message-bubble__meta mt-2 flex items-center justify-end gap-2 text-[11px]">
                                        {entry.authorLabel ? (
                                          <span className="tracking-wide">
                                            {entry.authorLabel}
                                          </span>
                                        ) : null}
                                        <span
                                          className={cn(
                                            "rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                                            sourceTagClass,
                                          )}
                                        >
                                          {entry.sourceTag}
                                        </span>
                                        <span aria-hidden>·</span>
                                        <span>
                                          {entry.createdAt
                                            ? new Date(entry.createdAt).toLocaleString()
                                            : "—"}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {!publicView ? (
                        <div className="candidate-comments-composer-panel">
                          {canChooseCommentType && !isCompanyScopedUser ? (
                            <div className="candidate-comments-composer-panel__meta">
                              <span className="candidate-comments-composer-panel__label">
                                Comment type
                              </span>
                              <div
                                className="segmented-control"
                                role="group"
                                aria-label="Comment type"
                              >
                                <button
                                  type="button"
                                  className="segmented-control__item"
                                  data-active={commentType === "public"}
                                  onClick={() => setCommentType("public")}
                                >
                                  Public
                                </button>
                                <button
                                  type="button"
                                  className="segmented-control__item"
                                  data-active={commentType === "internal"}
                                  onClick={() => setCommentType("internal")}
                                >
                                  Internal
                                </button>
                              </div>
                            </div>
                          ) : null}

                          <div className="candidate-comments-composer">
                            <div
                              className={cn(
                                "form-rich-editor candidate-comments-composer__editor overflow-hidden",
                                (commentSendLoading || candidateId == null) &&
                                  "pointer-events-none opacity-60",
                              )}
                            >
                              <RichTextEditor
                                value={commentBody}
                                onChange={(value) => {
                                  setCommentBody(value);
                                  setCommentSendSuccess(false);
                                }}
                                placeholder="Write a comment…"
                                bodyClassName="candidate-comments-composer__body"
                              />
                            </div>

                            {commentAttachments.length > 0 ? (
                              <div className="candidate-comments-composer__attachments">
                                {commentAttachments.map((f, idx) => (
                                  <span
                                    key={`${f.name}:${f.size}:${idx}`}
                                    className="candidate-comments-composer__attachment-chip"
                                  >
                                    <Paperclip
                                      className="candidate-comments-composer__attachment-icon"
                                      aria-hidden
                                    />
                                    <span className="candidate-comments-composer__attachment-name">
                                      {f.name}
                                    </span>
                                    <button
                                      type="button"
                                      className="candidate-comments-composer__attachment-remove"
                                      disabled={commentSendLoading}
                                      onClick={() => {
                                        setCommentAttachments((prev) =>
                                          prev.filter((_, i) => i !== idx),
                                        );
                                      }}
                                      aria-label={`Remove ${f.name}`}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            <div className="candidate-comments-composer__footer">
                              <input
                                ref={commentAttachmentInputRef}
                                type="file"
                                multiple
                                accept=".pdf,.docx,.txt,.png,.jpeg,.jpg,image/png,image/jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                                className="sr-only"
                                aria-hidden
                                onChange={(e) => {
                                  const files = Array.from(e.target.files ?? []);
                                  if (!files.length) return;
                                  const invalid = files
                                    .map((f) => validateCandidateCommentAttachment(f))
                                    .find(Boolean);
                                  if (invalid) {
                                    setCommentSendError(String(invalid));
                                    setCommentSendSuccess(false);
                                    if (commentAttachmentInputRef.current) {
                                      commentAttachmentInputRef.current.value = "";
                                    }
                                    return;
                                  }
                                  setCommentAttachments((prev) => [...prev, ...files]);
                                  setCommentSendError(null);
                                  setCommentSendSuccess(false);
                                  if (commentAttachmentInputRef.current) {
                                    commentAttachmentInputRef.current.value = "";
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={commentSendLoading || candidateId == null}
                                onClick={() => commentAttachmentInputRef.current?.click()}
                              >
                                <Paperclip className="h-3.5 w-3.5" />
                                Attach file
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  commentSendLoading ||
                                  candidateId == null ||
                                  (!hasCommentHtmlContent(commentBody) &&
                                    commentAttachments.length === 0)
                                }
                                onClick={handleSendComment}
                              >
                                <Send className="h-3.5 w-3.5" />
                                {commentSendLoading ? "Posting…" : "Post comment"}
                              </Button>
                            </div>
                          </div>

                          {commentSendError ? (
                            <div className="candidate-comments-composer-panel__alert candidate-comments-composer-panel__alert--error">
                              {commentSendError}
                            </div>
                          ) : null}
                          {commentSendSuccess ? (
                            <div className="candidate-comments-composer-panel__alert candidate-comments-composer-panel__alert--success">
                              Comment posted.
                            </div>
                          ) : null}
                        </div>
                        ) : null}
                      </div>

                      {!publicView && candidateId == null ? (
                        <p className="text-xs text-amber-600">
                          Please save the candidate first to add comments.
                        </p>
                      ) : null}
                    </div>
                  )}

                  {activeTab === "interview-request" && canRequestInterview && (
                    <div className="candidate-client-request">
                   

                      <div className="candidate-client-request__card">
                        <div className="candidate-client-request__field">
                          <span className="form-field-label" id="client-request-type-label">
                            Request type
                          </span>
                          <div
                            className="segmented-control segmented-control--equal"
                            role="group"
                            aria-labelledby="client-request-type-label"
                          >
                            <button
                              type="button"
                              className="segmented-control__item"
                              data-active={clientRequestType === "interview_request"}
                              onClick={() => {
                                setClientRequestType("interview_request");
                                setClientOfferStartDate("");
                                setInterviewSlots([]);
                                setOfferProvideEquipment(false);
                                setOfferJobEquipment([]);
                                setOfferDescriptionSpecs("");
                                setOfferEquipmentSaved(false);
                                setOfferEquipmentModalOpen(false);
                                setInterviewRequestError(null);
                                setInterviewRequestSuccess(false);
                              }}
                            >
                              Interview request
                            </button>
                            <button
                              type="button"
                              className="segmented-control__item"
                              data-active={clientRequestType === "send_offer"}
                              onClick={() => {
                                setClientRequestType("send_offer");
                                setInterviewRequestError(null);
                                setInterviewRequestSuccess(false);
                              }}
                            >
                              Send offer
                            </button>
                          </div>
                        </div>

                        {clientRequestType === "interview_request" ? (
                          <div className="candidate-client-request__field candidate-client-request__slots-field">
                            <span className="form-field-label">
                              Proposed interview times
                            </span>
                            <InterviewSlotChipPicker
                              value={interviewSlots}
                              onChange={(next) => {
                                setInterviewSlots(next);
                                setInterviewRequestSuccess(false);
                              }}
                              maxSlots={MAX_INTERVIEW_SLOTS}
                              disabled={
                                interviewRequestLoading || candidateId == null
                              }
                            />
                          </div>
                        ) : null}

                        {clientRequestType === "send_offer" ? (
                          <>
                            <div className="candidate-client-request__field">
                              <label
                                htmlFor="client-offer-start-date"
                                className="form-field-label"
                              >
                                Start date
                              </label>
                              <Input
                                id="client-offer-start-date"
                                type="date"
                                value={clientOfferStartDate}
                                onChange={(e) => {
                                  setClientOfferStartDate(e.target.value);
                                  setInterviewRequestSuccess(false);
                                }}
                                disabled={
                                  interviewRequestLoading || candidateId == null
                                }
                              />
                            </div>

                            <div className="candidate-client-request__toggle-row">
                              <span
                                className="form-field-label"
                                id="offer-provide-equipment-label"
                              >
                                Will you provide equipment for this talent?
                              </span>
                              <label
                                className={cn(
                                  "toggle",
                                  offerProvideEquipment && "on",
                                )}
                                role="switch"
                                aria-labelledby="offer-provide-equipment-label"
                                aria-checked={offerProvideEquipment}
                                tabIndex={
                                  interviewRequestLoading || candidateId == null
                                    ? -1
                                    : 0
                                }
                                onClick={handleOfferEquipmentToggle}
                                onKeyDown={(e) => {
                                  if (interviewRequestLoading || candidateId == null) {
                                    return;
                                  }
                                  if (e.key !== " " && e.key !== "Enter") return;
                                  e.preventDefault();
                                  handleOfferEquipmentToggle();
                                }}
                              >
                                <span className="toggle-track">
                                  <span className="toggle-thumb" />
                                </span>
                                <span className="toggle-label">
                                  {offerProvideEquipment ? "Yes" : "No"}
                                </span>
                              </label>
                            </div>

                            {offerProvideEquipment && offerEquipmentSaved ? (
                              <EquipmentSavedSummary
                                jobEquipment={offerJobEquipment}
                                descriptionSpecs={offerDescriptionSpecs}
                                onEdit={openOfferEquipmentModal}
                                disabled={
                                  interviewRequestLoading || candidateId == null
                                }
                              />
                            ) : null}
                          </>
                        ) : null}

                        <div className="candidate-client-request__field">
                          <label
                            htmlFor="interview-request-description"
                            className="form-field-label"
                          >
                            {clientRequestType === "send_offer"
                              ? "Offer request description"
                              : "Request description"}
                          </label>
                          <Textarea
                            id="interview-request-description"
                            rows={5}
                            value={interviewRequestDescription}
                            onChange={(e) => {
                              setInterviewRequestDescription(e.target.value);
                              setInterviewRequestSuccess(false);
                            }}
                            placeholder={
                              clientRequestType === "send_offer"
                                ? "Please send offer to this candidate."
                                : "Please schedule second interview round."
                            }
                            className="candidate-client-request__textarea"
                            disabled={interviewRequestLoading || candidateId == null}
                          />
                        </div>

                        <div className="candidate-client-request__footer">
                          <Button
                            type="button"
                            disabled={
                              interviewRequestLoading ||
                              candidateId == null ||
                              !interviewRequestDescription.trim() ||
                              (clientRequestType === "interview_request" &&
                                !hasFilledInterviewSlot(interviewSlots)) ||
                              (clientRequestType === "send_offer" &&
                                !clientOfferStartDate.trim()) ||
                              (clientRequestType === "send_offer" &&
                                offerProvideEquipment &&
                                (!offerEquipmentSaved ||
                                  offerJobEquipment.length === 0 ||
                                  !offerDescriptionSpecs.trim()))
                            }
                            onClick={handleSendInterviewRequest}
                          >
                            <Send className="h-3.5 w-3.5" />
                            {interviewRequestLoading
                              ? "Sending…"
                              : clientRequestType === "send_offer"
                                ? "Send offer request"
                                : "Send interview request"}
                          </Button>
                        </div>
                      </div>

                      {interviewRequestError ? (
                        <div
                          className="candidate-client-request__alert candidate-client-request__alert--error"
                          role="alert"
                        >
                          {interviewRequestError}
                        </div>
                      ) : null}
                      {interviewRequestSuccess ? (
                        <div
                          className="candidate-client-request__alert candidate-client-request__alert--success"
                          role="status"
                        >
                          {clientRequestType === "send_offer"
                            ? "Offer request sent."
                            : "Interview request sent."}
                        </div>
                      ) : null}

                      {candidateId == null ? (
                        <p className="candidate-client-request__hint">
                          Please save the candidate first to send a request.
                        </p>
                      ) : null}
                    </div>
                  )}

                  {activeTab === "resume" && (
                    <CandidateResumeTab
                      candidate={candidate}
                      resumeFileName={resumeFileName}
                      canUpdateResume={canUpdateResume}
                      candidateId={candidateId}
                      jobId={jobId}
                      onResumeUpdated={onResumeUpdated}
                    />
                  )}

                  {activeTab === "review-outcome" && (
                    <div className="space-y-4">
                      {!hasReviewOutcome &&
                      displayQuestionReviews.length === 0 ? (
                        <div className="candidate-review-empty">
                          <FileText className="mx-auto h-12 w-12" />
                          <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                            No review outcome yet
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-muted)]">
                            {isReadOnlyViewer
                              ? "The review outcome will appear here once it is available."
                              : "Add an interview transcript and click Generate Outcome to see the review."}
                          </p>
                          {!isReadOnlyViewer ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="mt-4"
                              onClick={handleJumpToTranscript}
                            >
                              Add Transcript
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <>
                          {hasReviewOutcome ? (
                            reviewOutcomeEditing ? (
                        <div className="candidate-review-outcome">
                          <div className="candidate-review-outcome__header">
                            <div className="candidate-review-outcome__header-main">
                              <div className="candidate-review-outcome__icon">
                                <FileCheck className="h-5 w-5" aria-hidden />
                              </div>
                              <div>
                                <div className="candidate-review-outcome__title">
                                  Edit review outcome
                                </div>
                                <div className="candidate-review-outcome__subtitle">
                                  Format headings, lists, and summary for the
                                  candidate assessment.
                                </div>
                              </div>
                            </div>
                            <div className="candidate-review-outcome__header-actions">
                              <div className="candidate-review-outcome__rating-editor">
                                <span className="candidate-review-outcome__rating-editor-label">
                                  Rating
                                </span>
                                <EditableStarRating
                                  value={reviewOutcomeDraftRating}
                                  onChange={setReviewOutcomeDraftRating}
                                />
                                <Input
                                  type="number"
                                  min={0}
                                  max={5}
                                  step={0.1}
                                  value={reviewOutcomeDraftRating}
                                  onChange={(e) => {
                                    const next = Number.parseFloat(
                                      e.target.value,
                                    );
                                    setReviewOutcomeDraftRating(
                                      Number.isFinite(next)
                                        ? Math.max(0, Math.min(5, next))
                                        : 0,
                                    );
                                  }}
                                  className="candidate-review-outcome__rating-input"
                                  aria-label="Review outcome rating"
                                />
                                <span className="candidate-review-outcome__rating-value">
                                  / 5
                                </span>
                              </div>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  hydrateReviewOutcomeDraft();
                                  setReviewOutcomeEditing(false);
                                }}
                                disabled={reviewOutcomeSaveLoading}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => void handleSaveReviewOutcome()}
                                disabled={reviewOutcomeSaveLoading}
                              >
                                {reviewOutcomeSaveLoading
                                  ? "Saving…"
                                  : "Save changes"}
                              </Button>
                            </div>
                          </div>
                          <div className="candidate-review-outcome__body">
                            {reviewOutcomeSaveError ? (
                              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                {reviewOutcomeSaveError}
                              </div>
                            ) : null}
                            <div className="form-rich-editor candidate-review-outcome-editor">
                              <RichTextEditor
                                value={reviewOutcomeDraftHtml}
                                onChange={setReviewOutcomeDraftHtml}
                                placeholder="Write strengths, gaps, and your final recommendation…"
                                bodyClassName="candidate-eval-prose"
                              />
                            </div>
                          </div>
                        </div>
                            ) : (
                        <div className="candidate-review-outcome">
                          <div className="candidate-review-outcome__header">
                            <div className="candidate-review-outcome__header-main">
                              <div className="candidate-review-outcome__icon">
                                <FileCheck className="h-5 w-5" aria-hidden />
                              </div>
                              <div>
                                <div className="candidate-review-outcome__title">
                                  Review outcome
                                </div>
                                <div className="candidate-review-outcome__subtitle">
                                  Interview transcript assessment
                                </div>
                              </div>
                            </div>
                            <div className="candidate-review-outcome__header-actions">
                              <div className="candidate-review-outcome__rating-chip">
                                <RatingStars rating={reviewOutcomeRating} />
                                <span className="candidate-review-outcome__rating-value">
                                  {formatReviewRating(reviewOutcomeRating)} / 5
                                </span>
                              </div>
                              {canEditReviewOutcome ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  icon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    hydrateReviewOutcomeDraft();
                                    setReviewOutcomeEditing(true);
                                  }}
                                >
                                  Edit
                                </Button>
                              ) : null}
                            </div>
                          </div>
                          <div className="candidate-review-outcome__body">
                            <div
                              className="candidate-eval-prose candidate-review-outcome__content"
                              dangerouslySetInnerHTML={{
                                __html: reviewOutcomeHtml,
                              }}
                            />
                          </div>
                        </div>
                            )
                          ) : null}
                          {displayQuestionReviews.length > 0 ? (
                            <div className="candidate-review-qa">
                              <div className="candidate-review-qa__header">
                                <div className="candidate-review-qa__header-main">
                                  <div className="candidate-review-qa__icon">
                                    <MessageSquare
                                      className="h-5 w-5"
                                      aria-hidden
                                    />
                                  </div>
                                  <div>
                                    <div className="candidate-review-qa__title">
                                      Questions &amp; Answers
                                    </div>
                                    <div className="candidate-review-qa__subtitle">
                                      Per-question interview review
                                    </div>
                                  </div>
                                </div>
                              </div>
                              <div className="candidate-review-qa__list">
                                {displayQuestionReviews.map((item, index) => (
                                  <div
                                    key={`${index}-${item.question.slice(0, 40)}`}
                                    className={cn(
                                      "candidate-review-qa__item",
                                      !item.answered &&
                                        "candidate-review-qa__item--unanswered",
                                    )}
                                  >
                                    <div className="candidate-review-qa__item-header">
                                      <span className="candidate-review-qa__badge">
                                        Q{index + 1}
                                      </span>
                                      <p className="candidate-review-qa__question">
                                        {item.question}
                                      </p>
                                      <span
                                        className={cn(
                                          "candidate-review-qa__status",
                                          item.answered
                                            ? "candidate-review-qa__status--answered"
                                            : "candidate-review-qa__status--unanswered",
                                        )}
                                      >
                                        {item.answered
                                          ? "Answered"
                                          : "Not answered"}
                                      </span>
                                      {item.rating != null ? (
                                        <div className="candidate-review-qa__rating-chip">
                                          <RatingStars rating={item.rating} />
                                          <span className="candidate-review-qa__rating-value">
                                            {formatReviewRating(item.rating)} / 5
                                          </span>
                                        </div>
                                      ) : null}
                                    </div>
                                    <div className="candidate-review-qa__summary">
                                      <span className="candidate-review-qa__summary-label">
                                        Summary
                                      </span>
                                      <p className="candidate-review-qa__summary-text">
                                        {item.summary.trim()
                                          ? item.summary
                                          : "This question was not answered during the interview."}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  )}
                  </>
                )}
            </div>
            {!shouldShowCommentsOnlyPanel || showCandidateAside ? (
              <aside className="candidate-details-aside">{sidebarContent}</aside>
            ) : null}
          </div>
        </>
      ) : (
        <div className="candidate-details-body candidate-details-body--single">
          <div className="candidate-profile-tabs-bar">
            <div
              className="segmented-control"
              role="tablist"
              aria-label="Candidate profile sections"
            >
              {visibleTabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === t.id}
                    data-active={activeTab === t.id}
                    onClick={() => setActiveTab(t.id)}
                    className="segmented-control__item"
                  >
                    <Icon
                      className="segmented-control__item-icon"
                      aria-hidden
                    />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="candidate-profile-content overflow-y-auto p-4">
            {sidebarContent}
          </div>
        </div>
      )}

        {candidateDataSave?.show ? (
          <div className="pointer-events-auto relative z-20 flex shrink-0 items-center justify-between gap-4 border-t border-slate-200/80 bg-[var(--bg-2)] px-5 py-4 shadow-[0_-8px_30px_-12px_rgba(0,0,0,0.55)]">
            <p className="min-w-0 flex-1 text-sm leading-snug text-slate-600">
              {candidateDataSave.error ? (
                <span className="font-medium text-rose-600">
                  {candidateDataSave.error}
                </span>
              ) : (
                <span>
                  You have unsaved edits to this candidate.{" "}
                  <span className="text-slate-500">
                    Save to sync with the server.
                  </span>
                </span>
              )}
            </p>
            <Button
              type="button"
              className="min-w-[110px] shrink-0"
              disabled={candidateDataSave.loading}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                candidateDataSave.onSave();
              }}
            >
              {candidateDataSave.loading ? "Saving…" : "Save"}
            </Button>
          </div>
        ) : null}

        <Modal
          open={offerEquipmentModalOpen}
          onClose={closeOfferEquipmentModal}
          title="Equipment for this talent"
          description="Add equipment items and their specifications."
          contentClassName="max-w-lg"
          surface="form"
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={closeOfferEquipmentModal}
                disabled={interviewRequestLoading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleOfferEquipmentModalSave}
                disabled={interviewRequestLoading}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-4">
            {offerEquipmentModalError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {offerEquipmentModalError}
              </div>
            ) : null}
            <div className="candidate-client-request__field">
              <label htmlFor="offer-job-equipment-modal" className="form-field-label">
                Equipment
              </label>
              <p className="candidate-client-request__field-hint">
                Type equipment and click Add, or press Enter.
              </p>
              <EquipmentChipInput
                id="offer-job-equipment-modal"
                value={offerEquipmentDraft.jobEquipment}
                onChange={(next) => {
                  setOfferEquipmentDraft((prev) => ({ ...prev, jobEquipment: next }));
                  setOfferEquipmentModalError(null);
                }}
                placeholder="Type equipment (e.g. monitor)…"
                disabled={interviewRequestLoading}
                aria-label="Equipment items"
              />
            </div>
            <div className="candidate-client-request__field">
              <label
                htmlFor="offer-description-specs-modal"
                className="form-field-label"
              >
                Equipment specifications
              </label>
              <p className="candidate-client-request__field-hint">
                Detailed specs (comma-separated or one per line).
              </p>
              <Textarea
                id="offer-description-specs-modal"
                rows={4}
                value={offerEquipmentDraft.descriptionSpecs}
                onChange={(e) => {
                  setOfferEquipmentDraft((prev) => ({
                    ...prev,
                    descriptionSpecs: e.target.value,
                  }));
                  setOfferEquipmentModalError(null);
                }}
                placeholder='e.g. MacBook Pro 16", 32GB RAM, Noise-cancelling headset'
                className="candidate-client-request__textarea"
                disabled={interviewRequestLoading}
              />
            </div>
          </div>
        </Modal>

        <Modal
          open={generateIqModalOpen}
          onClose={() => {
            setGenerateIqModalOpen(false);
          }}
          title="Generate interview questions?"
          description="You changed the rating. Do you want to generate interview questions as well?"
          contentClassName="max-w-xl"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setPendingGenerateIq(false);
                  pendingPersonalSave?.onGenerateIqChoice?.(false);
                  setGenerateIqModalOpen(false);
                }}
                disabled={personalSaveLoading}
              >
                No
              </Button>
              <Button
                onClick={() => {
                  setPendingGenerateIq(true);
                  pendingPersonalSave?.onGenerateIqChoice?.(true);
                  setGenerateIqModalOpen(false);
                }}
                disabled={personalSaveLoading}
              >
                Yes, generate
              </Button>
            </>
          }
        />

        <CreateOfferModal
          open={sendOfferModalOpen}
          onClose={() => setSendOfferModalOpen(false)}
          candidateId={candidateId}
          jobId={parsedJobId}
          candidateName={candidate.name || ""}
          jobTitle={displayJobTitle || ""}
          companyName={companyName || user?.company_name || undefined}
          createdByUserId={user?.id}
          logoVariant={offerLogoVariant}
        />

        <Modal
          open={deleteCommentModalOpen}
          onClose={() => {
            setDeleteCommentModalOpen(false);
            setDeleteCommentTarget(null);
          }}
          title="Delete comment?"
          description="This action cannot be undone."
          contentClassName="max-w-md"
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setDeleteCommentModalOpen(false);
                  setDeleteCommentTarget(null);
                }}
                disabled={commentEditLoading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  const t = deleteCommentTarget;
                  if (!t) return;
                  void (async () => {
                    const ok = await handleDeleteComment({
                      candidateId: t.candidateId,
                      commentId: t.commentId,
                    });
                    if (!ok) return;
                    setDeleteCommentModalOpen(false);
                    setDeleteCommentTarget(null);
                  })();
                }}
                disabled={commentEditLoading || !deleteCommentTarget}
              >
                {commentEditLoading ? "Deleting…" : "Delete"}
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-xl border border-slate-200/80 bg-[var(--bg-2)] px-3 py-2 text-sm text-slate-700">
              {(deleteCommentTarget?.preview ?? "").slice(0, 240)}
              {(deleteCommentTarget?.preview ?? "").length > 240 ? "…" : ""}
            </div>
            {commentEditError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {commentEditError}
              </div>
            ) : null}
          </div>
        </Modal>

        <Modal
          open={sendPrepSheetModalOpen}
          onClose={() => setSendPrepSheetModalOpen(false)}
          title="Send prep sheet"
          description={`Choose a prep sheet to attach for ${candidate.name || "candidate"}`}
          contentClassName="max-w-lg"
          footer={
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSendPrepSheetModalOpen(false)}
            >
              Cancel
            </Button>
          }
        >
          <div className="prep-sheet-send-modal">
            {sendPrepSheetError ? (
              <div className="prep-sheet-modal__alert prep-sheet-modal__alert--error">
                {sendPrepSheetError}
              </div>
            ) : null}
            {prepSheetLoading ? (
              <div
                className="prep-sheet-modal__textarea prep-sheet-modal__textarea--skeleton"
                aria-hidden
              >
                <span />
                <span />
                <span />
              </div>
            ) : prepSheets.length > 0 ? (
              <ul className="prep-sheet-modal__history-list">
                {prepSheets.map((sheet, sheetIndex) => {
                  const sheetLabel = prepSheets.length - sheetIndex;
                  const createdLabel = new Date(sheet.created_at).toLocaleString(
                    [],
                    {
                      dateStyle: "medium",
                      timeStyle: "short",
                    },
                  );
                  const documentTitle =
                    sheet.content?.title?.trim() ||
                    sheet.content?.position?.trim() ||
                    prepSheetDocumentTitle(sheet);
                  const isSelected =
                    selectedPrepSheetForMessage?.id === sheet.id;
                  return (
                    <li key={sheet.id} className="prep-sheet-modal__history-item">
                      <button
                        type="button"
                        className={cn(
                          "form-control-trigger prep-sheet-modal__history-trigger w-full text-left",
                          isSelected && "prep-sheet-modal__history-trigger--active",
                        )}
                        onClick={() => handleSelectPrepSheetForMessage(sheet)}
                      >
                        <span
                          className="prep-sheet-modal__history-icon"
                          aria-hidden
                        >
                          <ClipboardList size={16} />
                        </span>
                        <span className="prep-sheet-modal__history-trigger-content">
                          <span className="prep-sheet-modal__history-toggle-row">
                            <span className="prep-sheet-modal__history-toggle-title">
                              Prep sheet #{sheetLabel}
                            </span>
                            <span className="prep-sheet-modal__history-chip">
                              {sheet.interviewer_type}
                            </span>
                          </span>
                          <span className="prep-sheet-modal__history-doc-title">
                            {documentTitle}
                          </span>
                          <span className="prep-sheet-modal__history-date">
                            {createdLabel}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="prep-sheet-modal__empty">
                <ClipboardList
                  className="prep-sheet-modal__empty-icon"
                  size={28}
                  aria-hidden
                />
                <p>
                  No prep sheet yet. Use <strong>Prep sheet</strong> above to
                  generate one first.
                </p>
              </div>
            )}
          </div>
        </Modal>

        <Modal
          open={prepSheetModalOpen}
          onClose={() => {
            if (prepSheetSending) return;
            setPrepSheetModalOpen(false);
          }}
          title="Interview Preparation Sheet"
          description="Generate and review candidate prep documents"
          contentClassName="max-w-6xl"
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPrepSheetModalOpen(false)}
                disabled={prepSheetSending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleSavePrepSheet()}
                disabled={
                  prepSheetSending ||
                  prepSheetPromptLoading ||
                  candidateId == null
                }
              >
                {prepSheetSending ? "Saving…" : "Save"}
              </Button>
            </>
          }
        >
          <div className="prep-sheet-modal">
            {(prepSheetError ||
              prepSheetSendError ||
              prepSheetSendSuccess ||
              candidateId == null) && (
              <div className="prep-sheet-modal__alerts">
                {prepSheetError ? (
                  <div
                    className="prep-sheet-modal__alert prep-sheet-modal__alert--error"
                    role="alert"
                  >
                    {prepSheetError}
                  </div>
                ) : null}
                {prepSheetSendError ? (
                  <div
                    className="prep-sheet-modal__alert prep-sheet-modal__alert--error"
                    role="alert"
                  >
                    {prepSheetSendError}
                  </div>
                ) : null}
                {prepSheetSendSuccess ? (
                  <div
                    className="prep-sheet-modal__alert prep-sheet-modal__alert--success"
                    role="status"
                  >
                    Prep sheet generated successfully.
                  </div>
                ) : null}
                {candidateId == null ? (
                  <div
                    className="prep-sheet-modal__alert prep-sheet-modal__alert--warning"
                    role="alert"
                  >
                    Please save the candidate first to generate a prep sheet.
                  </div>
                ) : null}
              </div>
            )}

            <div className="prep-sheet-modal__layout">
              <div className="prep-sheet-modal__aside">
                <div className="prep-sheet-modal__overview">
                  <div className="prep-sheet-modal__card prep-sheet-modal__card--candidate">
                    <span className="prep-sheet-modal__card-label">
                      <User size={14} aria-hidden />
                      Candidate
                    </span>
                    <span className="prep-sheet-modal__card-value">
                      {candidate.name || "—"}
                    </span>
                  </div>
                  <div className="prep-sheet-modal__card prep-sheet-modal__card--job">
                    <span className="prep-sheet-modal__card-label">
                      <Briefcase size={14} aria-hidden />
                      Job
                    </span>
                    <span className="prep-sheet-modal__card-value">
                      {displayJobTitle || "—"}
                    </span>
                  </div>
                </div>

                <div className="prep-sheet-modal__toolbar">
                  <div className="prep-sheet-modal__toolbar-field">
                    <label
                      className="prep-sheet-modal__toolbar-label"
                      htmlFor="prep-sheet-interviewer-type"
                    >
                      Interviewer type
                    </label>
                    <Select
                      id="prep-sheet-interviewer-type"
                      value={prepSheetInterviewerType}
                      onChange={(e) =>
                        setPrepSheetInterviewerType(e.target.value)
                      }
                    >
                      <option value="Technical">Technical</option>
                      <option value="HR">HR</option>
                      <option value="Manager">Manager</option>
                    </Select>
                  </div>
                  <p className="prep-sheet-modal__toolbar-meta">
                    Candidate #{candidateId ?? "—"} · Job #
                    {parsedJobId ?? "—"}
                  </p>
                </div>

                <section
                  className="prep-sheet-modal__section prep-sheet-modal__section--history"
                  aria-labelledby="prep-sheet-history-title"
                >
                  <div className="prep-sheet-modal__section-head prep-sheet-modal__section-head--row">
                    <div className="prep-sheet-modal__section-head-text">
                      <h3
                        id="prep-sheet-history-title"
                        className="prep-sheet-modal__section-title"
                      >
                        Generated prep sheets
                      </h3>
                      <p className="prep-sheet-modal__section-desc">
                        Open a generated prep document to review or download.
                      </p>
                    </div>
                    {!prepSheetLoading && prepSheets.length > 0 ? (
                      <span className="prep-sheet-modal__history-count">
                        {prepSheets.length} sheet
                        {prepSheets.length === 1 ? "" : "s"}
                      </span>
                    ) : null}
                  </div>

                  {prepSheetLoading ? (
                      <div
                        className="prep-sheet-modal__textarea prep-sheet-modal__textarea--skeleton"
                        aria-hidden
                      >
                        <span />
                        <span />
                        <span />
                      </div>
                    ) : prepSheets.length > 0 ? (
                      <ul className="prep-sheet-modal__history-list">
                        {prepSheets.map((sheet, sheetIndex) => {
                          const sheetLabel = prepSheets.length - sheetIndex;
                          const createdLabel = new Date(
                            sheet.created_at,
                          ).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          });
                          const documentTitle =
                            sheet.content?.position?.trim() ||
                            sheet.content?.title?.trim() ||
                            "Prep document";
                          return (
                            <li
                              key={sheet.id}
                              className="prep-sheet-modal__history-item"
                            >
                              <Link
                                to={prepSheetDocumentPath(
                                  sheet.candidate_id,
                                  sheet.id,
                                )}
                                className="form-control-trigger prep-sheet-modal__history-trigger prep-sheet-modal__history-link"
                                onClick={() => setPrepSheetModalOpen(false)}
                              >
                                <span
                                  className="prep-sheet-modal__history-icon"
                                  aria-hidden
                                >
                                  <ClipboardList size={16} />
                                </span>
                                <span className="prep-sheet-modal__history-trigger-content">
                                  <span className="prep-sheet-modal__history-toggle-row">
                                    <span className="prep-sheet-modal__history-toggle-title">
                                      Prep sheet #{sheetLabel}
                                    </span>
                                    <span className="prep-sheet-modal__history-chip">
                                      {sheet.interviewer_type}
                                    </span>
                                    <span className="prep-sheet-modal__history-qty">
                                      Document
                                    </span>
                                  </span>
                                  <span className="prep-sheet-modal__history-doc-title">
                                    {documentTitle}
                                  </span>
                                  <span className="prep-sheet-modal__history-date">
                                    {createdLabel}
                                  </span>
                                </span>
                                <ChevronDown
                                  className="h-4 w-4 shrink-0 -rotate-90 text-[var(--text-muted)]"
                                  aria-hidden
                                />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <div className="prep-sheet-modal__empty">
                        <ClipboardList
                          className="prep-sheet-modal__empty-icon"
                          size={28}
                          aria-hidden
                        />
                        <p>
                          No prep sheet yet. Click <strong>Save</strong> to
                          generate a prep document for this candidate.
                        </p>
                      </div>
                    )}
                </section>
              </div>

              <section
                className="prep-sheet-modal__prompts-panel"
                aria-labelledby="prep-sheet-prompts-title"
              >
                <div className="prep-sheet-modal__section-head">
                  <h3
                    id="prep-sheet-prompts-title"
                    className="prep-sheet-modal__section-title"
                  >
                    Interview prompts
                  </h3>
                  <p className="prep-sheet-modal__section-desc">
                    Edit prompts for this job, then save to update and generate a
                    prep sheet.
                  </p>
                </div>

                <div className="prep-sheet-modal__prompts">
                  <PrepSheetPromptField
                    label="Initial prompt"
                    description="Base instructions for generating the prep sheet."
                    value={prepSheetInitialPrompt}
                    loading={prepSheetPromptLoading}
                    disabled={prepSheetSending || prepSheetPromptLoading}
                    onChange={setPrepSheetInitialPrompt}
                  />
                  <PrepSheetPromptField
                    label="Final prompt"
                    description="Task-specific instructions used when generating the prep document."
                    value={prepSheetTaskPrompt}
                    loading={prepSheetPromptLoading}
                    disabled={prepSheetSending || prepSheetPromptLoading}
                    onChange={setPrepSheetTaskPrompt}
                  />
                </div>
              </section>
            </div>
          </div>
        </Modal>

        <Modal
          open={rejectModalOpen}
          onClose={() => {
            if (rejectSubmitting) return;
            setRejectModalOpen(false);
          }}
          title={`Reject candidate for ${displayJobTitle || "this role"}`}
          description={
            candidate.name
              ? `Send a rejection for ${candidate.name}.`
              : undefined
          }
          surface="form"
          contentClassName="reject-candidate-modal max-w-2xl"
          bodyClassName="reject-candidate-modal__body"
          footer={
            <ModalFooter split className="reject-candidate-modal__footer">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRejectModalOpen(false)}
                disabled={rejectSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                iconRight={<Ban className="h-4 w-4" aria-hidden />}
                onClick={() => void handleRejectCandidate()}
                disabled={
                  rejectSubmitting || !rejectReason || !rejectClientReason.trim()
                }
              >
                {rejectSubmitting
                  ? "Rejecting…"
                  : rejectMessageEnabled
                    ? rejectEmailTiming === "scheduled"
                      ? "Schedule rejection email"
                      : "Reject with email"
                    : "Reject candidate"}
              </Button>
            </ModalFooter>
          }
        >
          <div className="reject-candidate-modal__content">
            {rejectError ? (
              <div className="reject-candidate-modal__alert reject-candidate-modal__alert--error">
                {rejectError}
              </div>
            ) : null}

            <div className="form-panel reject-candidate-modal__panel">
              <div className="reject-candidate-modal__field">
                <label className="form-field-label" htmlFor="reject-reason">
                  Reject reason
                </label>
                <Select
                  id="reject-reason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  disabled={rejectSubmitting}
                  className="mt-1.5 w-full"
                >
                  <optgroup label="Rejected by us">
                    {REJECTION_REASONS.filter(
                      (r) => r.group === "rejected_by_us",
                    ).map((reason) => (
                      <option key={reason.value} value={reason.value}>
                        {reason.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Rejected by the candidate">
                    {REJECTION_REASONS.filter(
                      (r) => r.group === "rejected_by_candidate",
                    ).map((reason) => (
                      <option key={reason.value} value={reason.value}>
                        {reason.label}
                      </option>
                    ))}
                  </optgroup>
                </Select>
              </div>

              <div className="reject-candidate-modal__field">
                <label
                  className="form-field-label"
                  htmlFor="reject-client-reason"
                >
                  What did the client say about this candidate?
                </label>
                <Textarea
                  id="reject-client-reason"
                  rows={3}
                  value={rejectClientReason}
                  onChange={(e) => setRejectClientReason(e.target.value)}
                  disabled={rejectSubmitting}
                  placeholder="Paste their reason from the email, in their words. Internal only — never sent to the candidate."
                  className="mt-1.5 w-full"
                />
              </div>

              <div className="reject-candidate-modal__field">
                <label className="form-field-label" htmlFor="reject-job-note">
                  Additional notes about the role{" "}
                  <span className="text-[var(--text-muted)]">Optional</span>
                </label>
                <Textarea
                  id="reject-job-note"
                  rows={3}
                  value={rejectJobNote}
                  onChange={(e) => setRejectJobNote(e.target.value)}
                  disabled={rejectSubmitting}
                  placeholder="Anything the client added about what they want for this role. This is what feeds the job description."
                  className="mt-1.5 w-full"
                />
              </div>

              <div className="reject-candidate-modal__toggle-row">
                <span className="form-field-label" id="reject-message-label">
                  Reject message
                  {!canSendRejectEmail ? (
                    <span className="text-[var(--text-muted)]">
                      {" "}
                      — candidate has no email
                    </span>
                  ) : null}
                </span>
                <label
                  className={cn("toggle", rejectMessageEnabled && "on")}
                  role="switch"
                  aria-labelledby="reject-message-label"
                  aria-checked={rejectMessageEnabled}
                  aria-disabled={!canSendRejectEmail}
                  tabIndex={rejectSubmitting || !canSendRejectEmail ? -1 : 0}
                  onClick={() => {
                    if (rejectSubmitting || !canSendRejectEmail) return;
                    setRejectMessageEnabled((prev) => !prev);
                  }}
                  onKeyDown={(e) => {
                    if (rejectSubmitting || !canSendRejectEmail) return;
                    if (e.key !== " " && e.key !== "Enter") return;
                    e.preventDefault();
                    setRejectMessageEnabled((prev) => !prev);
                  }}
                >
                  <span className="toggle-track">
                    <span className="toggle-thumb" />
                  </span>
                  <span className="toggle-label">
                    {rejectMessageEnabled ? "On" : "Off"}
                  </span>
                </label>
              </div>
            </div>

            {rejectMessageEnabled ? (
              <div className="form-panel reject-candidate-modal__panel reject-candidate-modal__email">
                <div className="reject-candidate-modal__email-head">
                  <Mail className="h-4 w-4" aria-hidden />
                  <span className="reject-candidate-modal__email-title">
                    Rejection email
                  </span>
                </div>

                <div className="reject-candidate-modal__timing-row">
                  <span className="form-field-label" id="reject-email-timing-label">
                    Send time
                  </span>
                  <div
                    className="segmented-control reject-candidate-modal__timing-toggle"
                    role="group"
                    aria-labelledby="reject-email-timing-label"
                  >
                    <button
                      type="button"
                      className="segmented-control__item"
                      data-active={rejectEmailTiming === "now"}
                      disabled={rejectSubmitting}
                      onClick={() => {
                        setRejectEmailTiming("now");
                        setRejectScheduledLocalTime("");
                      }}
                    >
                      Send now
                    </button>
                    <button
                      type="button"
                      className="segmented-control__item"
                      data-active={rejectEmailTiming === "scheduled"}
                      disabled={rejectSubmitting}
                      onClick={() => setRejectEmailTiming("scheduled")}
                    >
                      Schedule
                    </button>
                  </div>
                </div>

                {rejectEmailTiming === "scheduled" ? (
                  <div className="reject-candidate-modal__scheduled-box">
                    <label
                      htmlFor="reject-email-scheduled"
                      className="form-field-label"
                    >
                      Scheduled time
                    </label>
                    <Input
                      id="reject-email-scheduled"
                      type="datetime-local"
                      value={rejectScheduledLocalTime}
                      onChange={(e) => setRejectScheduledLocalTime(e.target.value)}
                      disabled={rejectSubmitting}
                      className="mt-1.5"
                      step={60}
                    />
                    <p className="reject-candidate-modal__scheduled-hint">
                      Format: YYYY-MM-DD HH:mm
                    </p>
                  </div>
                ) : null}

                <div className="reject-candidate-modal__field">
                  <label
                    htmlFor="reject-email-subject"
                    className="form-field-label"
                  >
                    Subject
                  </label>
                  <Input
                    id="reject-email-subject"
                    value={rejectEmailSubject}
                    onChange={(e) => setRejectEmailSubject(e.target.value)}
                    disabled={rejectSubmitting}
                    className="mt-1.5"
                  />
                </div>

                <div className="reject-candidate-modal__field">
                  <label htmlFor="reject-email-body" className="form-field-label">
                    Message
                  </label>
                  <Textarea
                    id="reject-email-body"
                    value={rejectEmailBody}
                    onChange={(e) => setRejectEmailBody(e.target.value)}
                    disabled={rejectSubmitting}
                    rows={10}
                    className="reject-candidate-modal__email-body mt-1.5"
                    placeholder="Write your rejection message to the candidate…"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </Modal>
      {showShareCandidate && candidateId != null ? (
        <ShareCandidateModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          candidateId={candidateId}
          candidateName={displayCandidate.name}
          jobTitle={displayJobTitle}
          companyName={companyName}
          seniority={displayCandidate.seniority}
          rating={
            displayRating > 0
              ? displayRating % 1 === 0
                ? String(displayRating)
                : displayRating.toFixed(1)
              : null
          }
          location={displayCandidate.address !== "Empty" ? displayCandidate.address : undefined}
          senderName={user?.name?.trim() || user?.email?.trim() || undefined}
          publicShareUrl={publicShareUrl}
          publicShareActive={publicShareActive}
          onPublicShareUpdated={onPublicShareUpdated}
        />
      ) : null}
      <CookieExpiredModal
        open={cookieExpiredModalOpen}
        variant="messaging"
        message={linkedinCookieMessage}
        onClose={() => setCookieExpiredModalOpen(false)}
      />
    </div>
  );
}

function CandidateResumeTab({
  candidate,
  resumeFileName,
  canUpdateResume = false,
  candidateId,
  jobId,
  onResumeUpdated,
}: {
  candidate: ExtractedCandidateData;
  resumeFileName?: string;
  canUpdateResume?: boolean;
  candidateId?: number;
  jobId?: string;
  onResumeUpdated?: (resumeUrl: string) => void;
}) {
  const [localResumeUrl, setLocalResumeUrl] = useState<string | undefined>();
  const [localResumeFileName, setLocalResumeFileName] = useState<string | undefined>();
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeUploadError, setResumeUploadError] = useState<string | null>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalResumeUrl(undefined);
    setLocalResumeFileName(undefined);
    setResumeUploadError(null);
  }, [candidate.resumeUrl, candidateId]);

  const resolvedJobId = useMemo(() => {
    if (candidate.jobId != null && Number.isFinite(candidate.jobId)) {
      return candidate.jobId;
    }
    if (jobId?.trim()) {
      const parsed = Number.parseInt(jobId, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }, [candidate.jobId, jobId]);

  const resumeUrl = (localResumeUrl ?? candidate.resumeUrl)?.trim() || "";
  const displayResumeFileName =
    localResumeFileName?.trim() || resumeFileName?.trim() || "Resume";
  const hasSummary =
    Boolean(candidate.summaryHtml?.trim()) || candidate.summary.length > 0;
  const canUploadResume =
    canUpdateResume && candidateId != null && resolvedJobId != null;

  const handleResumeFileSelect = useCallback(
    async (file: File | undefined) => {
      if (!file || candidateId == null || resolvedJobId == null) return;
      const validationError = validateCandidateResumeFile(file);
      if (validationError) {
        setResumeUploadError(validationError);
        return;
      }
      setResumeUploadError(null);
      setResumeUploading(true);
      try {
        const res = await updateCandidateResume(candidateId, resolvedJobId, file);
        const nextUrl = res.resume_url?.trim();
        if (!nextUrl) {
          throw new Error("Resume upload succeeded but no URL was returned.");
        }
        setLocalResumeUrl(nextUrl);
        setLocalResumeFileName(file.name);
        onResumeUpdated?.(nextUrl);
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: string }).message)
            : "Failed to update resume";
        setResumeUploadError(msg);
      } finally {
        setResumeUploading(false);
        if (resumeInputRef.current) resumeInputRef.current.value = "";
      }
    },
    [candidateId, resolvedJobId, onResumeUpdated],
  );

  return (
    <div className="candidate-resume-tab">
      <div className="candidate-resume-tab__header">
        <h2 className="candidate-resume-tab__title">Resume</h2>
        {canUploadResume ? (
          <>
            <input
              ref={resumeInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-hidden
              onChange={(e) => {
                void handleResumeFileSelect(e.target.files?.[0]);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={resumeUploading}
              icon={<Pencil className="h-4 w-4" />}
              onClick={() => resumeInputRef.current?.click()}
            >
              {resumeUploading
                ? "Updating…"
                : resumeUrl
                  ? "Update resume"
                  : "Upload resume"}
            </Button>
          </>
        ) : null}
      </div>

      {resumeUploadError ? (
        <p className="candidate-resume-tab__upload-error" role="alert">
          {resumeUploadError}
        </p>
      ) : null}

      <section className="candidate-resume-tab__summary">
        <h3 className="candidate-resume-tab__summary-title">Summary</h3>
        {candidate.summaryHtml ? (
          <div
            className="candidate-details-summary-html candidate-resume-tab__summary-body"
            dangerouslySetInnerHTML={{ __html: candidate.summaryHtml }}
          />
        ) : candidate.summary.length > 0 ? (
          <ul className="candidate-resume-tab__summary-list">
            {candidate.summary.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        ) : (
          <p className="candidate-resume-tab__summary-empty">
            No summary available.
          </p>
        )}
      </section>

      <section className="candidate-resume-viewer">
        <div className="candidate-resume-viewer__frame">
          {resumeUrl ? (
            <iframe
              title={displayResumeFileName}
              src={resumeUrl}
              className="candidate-resume-viewer__iframe"
            />
          ) : (
            <div className="candidate-resume-viewer__empty">
              <FileText className="h-12 w-12 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                {displayResumeFileName}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                PDF not available for this candidate.
              </p>
            </div>
          )}
        </div>
      </section>

      {!hasSummary && !resumeUrl ? (
        <p className="candidate-resume-tab__hint text-sm text-[var(--text-muted)]">
          {canUploadResume
            ? "Upload a resume to see the summary and document preview here."
            : "Upload or extract a resume to see the summary and document preview here."}
        </p>
      ) : null}
    </div>
  );
}

function InterviewQuestionCard({
  index,
  question,
  idPrefix,
}: {
  index: number;
  question: NormalizedInterviewQuestionItem;
  idPrefix: string;
}) {
  return (
    <div className="interview-question-card">
      <div className="interview-question-card__body">
        <div className="interview-question-card__title">
          {index + 1}. {question.question}
        </div>
        {question.rephrase1 ? (
          <p className="interview-question-card__rephrase">
            Rephrase 1: {question.rephrase1}
          </p>
        ) : null}
        {question.rephrase2 ? (
          <p className="interview-question-card__rephrase">
            Rephrase 2: {question.rephrase2}
          </p>
        ) : null}
      </div>
      {question.whyThisQuestion.trim() ? (
        <WhyThisQuestionAccordion
          text={question.whyThisQuestion.trim()}
          id={idPrefix}
        />
      ) : null}
    </div>
  );
}

function WhyThisQuestionAccordion({ text, id }: { text: string; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`why-panel-${id}`}
        onClick={() => setOpen((o) => !o)}
        className="interview-question-why-toggle"
      >
        <span>Why this question</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? (
        <div
          id={`why-panel-${id}`}
          role="region"
          className="interview-question-why-panel"
        >
          {text}
        </div>
      ) : null}
    </div>
  );
}

function CandidateLanguageChip({
  entry,
  onRemove,
}: {
  entry: CandidateLanguageEntry;
  onRemove?: () => void;
}) {
  const lang = entry.lang.trim();
  if (!lang) return null;
  const styleLabel = formatCandidateLanguageStyleLabel(entry.style);

  return (
    <span className="candidate-language-editor__chip">
      <span className="candidate-language-editor__chip-text">
        {lang}
        {styleLabel ? (
          <span className="candidate-language-editor__chip-style">
            {" "}
            · {styleLabel}
          </span>
        ) : null}
      </span>
      {onRemove ? (
        <button
          type="button"
          className="candidate-language-editor__chip-remove"
          aria-label={`Remove ${lang}`}
          onClick={onRemove}
        >
          <X className="h-2.5 w-2.5" aria-hidden />
        </button>
      ) : null}
    </span>
  );
}

function CandidateLanguageDisplay({
  label,
  entries,
}: {
  label: string;
  entries: CandidateLanguageEntry[];
}) {
  return (
    <div className="candidate-detail-row candidate-detail-row--language">
      <span className="candidate-detail-row__label">{label}: </span>
      <div
        className="candidate-language-editor__chips candidate-language-editor__chips--readonly"
        role="list"
        aria-label={label}
      >
        {entries.map((entry, index) => (
          <span key={`${entry.lang}-${entry.style ?? "none"}-${index}`} role="listitem">
            <CandidateLanguageChip entry={entry} />
          </span>
        ))}
      </div>
    </div>
  );
}

function CandidateLanguageEditor({
  value,
  onChange,
}: {
  value: CandidateLanguageEntry[];
  onChange: (next: CandidateLanguageEntry[]) => void;
}) {
  const [draftLang, setDraftLang] = useState("");
  const [draftStyle, setDraftStyle] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const removeEntry = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const addEntry = useCallback(() => {
    const lang = draftLang.trim();
    if (!lang) {
      setDraftError("Enter a language name.");
      return;
    }
    const duplicate = value.some(
      (entry) =>
        entry.lang.trim().toLowerCase() === lang.toLowerCase() &&
        (entry.style ?? null) === draftStyle,
    );
    if (duplicate) {
      setDraftError("This language and level is already added.");
      return;
    }
    onChange([...value, { lang, style: draftStyle }]);
    setDraftLang("");
    setDraftStyle(null);
    setDraftError(null);
  }, [draftLang, draftStyle, onChange, value]);

  const handleDraftKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        addEntry();
      }
    },
    [addEntry],
  );

  return (
    <div className="candidate-language-editor">
      <span className="candidate-language-editor__label">Language:</span>
      <div className="candidate-language-editor__body">
        {value.length > 0 ? (
          <div
            className="candidate-language-editor__chips"
            role="list"
            aria-label="Added languages"
          >
            {value.map((entry, index) => (
              <span
                key={`${entry.lang}-${entry.style ?? "none"}-${index}`}
                role="listitem"
              >
                <CandidateLanguageChip
                  entry={entry}
                  onRemove={() => removeEntry(index)}
                />
              </span>
            ))}
          </div>
        ) : null}

        <div className="candidate-language-editor__composer">
          <Input
            value={draftLang}
            onChange={(event) => {
              setDraftLang(event.target.value);
              setDraftError(null);
            }}
            onKeyDown={handleDraftKeyDown}
            placeholder="e.g. English"
            className="candidate-language-editor__lang-input"
            aria-label="Language name"
          />

          <div
            className="candidate-language-editor__style-options"
            role="group"
            aria-label="Language proficiency"
          >
            {CANDIDATE_LANGUAGE_STYLE_OPTIONS.map((option) => {
              const selected = draftStyle === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "candidate-language-editor__style-option",
                    selected &&
                      "candidate-language-editor__style-option--selected",
                  )}
                >
                  <input
                    type="checkbox"
                    className="candidate-language-editor__style-checkbox"
                    checked={selected}
                    onChange={() =>
                      setDraftStyle(selected ? null : option.value)
                    }
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>

          {draftError ? (
            <p className="candidate-language-editor__error">{draftError}</p>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="candidate-language-editor__add"
            icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
            disabled={!draftLang.trim()}
            onClick={addEntry}
          >
            Add language
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  link,
}: {
  label: string;
  value: string;
  link?: boolean;
}) {
  return (
    <div className="candidate-detail-row">
      <span className="candidate-detail-row__label">{label}: </span>
      {link && value.startsWith("http") ? (
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="candidate-detail-row__value candidate-detail-row__value--link"
        >
          {value}
        </a>
      ) : (
        <span className="candidate-detail-row__value">{value}</span>
      )}
    </div>
  );
}

function RowEditable({
  label,
  value,
  onChange,
  placeholder,
  type,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  type?: React.HTMLInputTypeAttribute;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-2">
      <span className="text-[var(--text-muted)]">{label}:</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={type}
        inputMode={inputMode}
      />
    </div>
  );
}

function formatInterviewQuestionsForClipboard(normalized: {
  medium: NormalizedInterviewQuestionItem[];
  hard: NormalizedInterviewQuestionItem[];
}): string {
  const sections: string[] = [];

  const formatQuestion = (
    q: NormalizedInterviewQuestionItem,
    index: number,
  ): string => {
    const lines = [`${index + 1}. ${q.question.trim()}`];
    if (q.rephrase1.trim()) {
      lines.push(`Rephrase 1: ${q.rephrase1.trim()}`);
    }
    if (q.rephrase2.trim()) {
      lines.push(`Rephrase 2: ${q.rephrase2.trim()}`);
    }
    if (q.whyThisQuestion.trim()) {
      lines.push(`Why this question: ${q.whyThisQuestion.trim()}`);
    }
    return lines.join("\n");
  };

  const appendSection = (
    title: string,
    items: NormalizedInterviewQuestionItem[],
  ) => {
    if (items.length === 0) return;
    const lines = items.map((q, index) => formatQuestion(q, index));
    sections.push(`${title}\n\n${lines.join("\n\n")}`);
  };

  appendSection("Medium", normalized.medium);
  appendSection("Hard", normalized.hard);
  return sections.join("\n\n").trim();
}

function CopyToClipboardIconButton({
  getText,
  label,
}: {
  getText: () => string;
  label: string;
}) {
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    const text = getText().trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore (permissions / insecure context)
    }
  }, [getText]);

  return (
    <button
      type="button"
      className="candidate-resume-viewer__icon-btn"
      title={copied ? "Copied!" : label}
      aria-label={copied ? "Copied" : label}
      onClick={() => void handleCopy()}
    >
      {copied ? (
        <Check className="h-4 w-4" aria-hidden />
      ) : (
        <Copy className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}

function formatReviewRating(rating: number): string {
  if (!Number.isFinite(rating)) return "0";
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
}

function RatingStars({
  rating,
  colorVariant,
}: {
  rating: number;
  colorVariant?: "light" | "dark";
}) {
  return (
    <div className="inline-flex items-center gap-0.5">
      <RatingStarsDisplay value={rating} colorVariant={colorVariant} />
    </div>
  );
}

function EditableStarRating({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const normalized = Math.max(0, Math.min(5, Number.isFinite(value) ? value : 0));
  return (
    <div className="inline-flex items-center gap-0.5">
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = Math.min(1, Math.max(0, normalized - (star - 1)));
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              className="relative h-4 w-4 shrink-0 cursor-pointer"
              title={`Set rating to ${star}`}
            >
              <Star className="pointer-events-none absolute inset-0 h-4 w-4 rating-star-empty" fill="none" stroke="currentColor" strokeWidth={1.25} />
              <span
                className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden"
                style={{ width: `${fill * 100}%` }}
              >
                <Star
                  className="h-4 w-4"
                  style={{
                    fill: RATING_STAR_COLORS.default,
                    color: RATING_STAR_COLORS.default,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="candidate-eval-section">
      <div className="candidate-eval-section__title">
        {icon}
        {title}
      </div>
      <div className="candidate-eval-section__body">{children}</div>
    </div>
  );
}
