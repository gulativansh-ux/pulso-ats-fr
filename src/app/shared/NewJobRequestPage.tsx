import { useCallback, useMemo, useRef, useState } from "react";
import { apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useJobRequests } from "../jobRequests/JobRequestsContext";
import { useAcceptJobRequestAndNavigate } from "../jobRequests/useAcceptJobRequestAndNavigate";
import { PendingJobRequestCard } from "../jobRequests/PendingJobRequestCard";
import { openNotificationsBell } from "../jobRequests/openNotificationsBell";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader } from "../ui/Card";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Textarea } from "../ui/Textarea";
import { cn } from "../ui/cn";
import { useToast } from "../ui/Toast";
import {
  deriveCountryNamesFromStateCodes,
  LocationSelector,
} from "../components/LocationSelector";
import { getSalaryAmountError, getSalaryRangeError } from "./salaryValidation";
import { formatUserNumber, parseUserInteger, parseUserNumber } from "./numericInput";
import { Upload } from "lucide-react";

type JobRequestDraft = {
  client: string;
  position_title: string;
  urgency: "low" | "medium" | "high";
  salary_min: string;
  salary_max: string;
  selected_location_codes: number[];
  headcount: string;
  observations: string;
  meeting_transcript: string;
};

type Company = {
  company_id: number;
  company_uuid: string;
  company_name: string;
};

/** Response from POST /jobs/requests/extract (async processing continues on the server). */
type JobRequestExtractQueuedResponse = {
  message: string;
  user_id: string;
};

const emptyDraft: JobRequestDraft = {
  client: "",
  position_title: "",
  urgency: "medium",
  salary_min: "",
  salary_max: "",
  selected_location_codes: [],
  headcount: "",
  observations: "",
  meeting_transcript: "",
};

const JOB_REQUEST_SUBMITTED_TOAST = {
  duration: 10_000,
} as const;

const HEADCOUNT_MIN_ERROR = "Minimum allowed value is 1.";

/** Empty headcount is allowed. Any entered value must be an integer of at least 1. `1e3` is 1000. */
function getHeadcountError(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = parseUserInteger(trimmed);
  if (n == null || n < 1) return HEADCOUNT_MIN_ERROR;
  return null;
}

export function NewJobRequestPage() {
  const { user } = useAuth();
  const { push: pushToast } = useToast();
  const { jobRequests, acceptingId, rejectingId, rejectJobRequest, refreshJobRequests } =
    useJobRequests();
  const acceptJobRequestAndDescribe = useAcceptJobRequestAndNavigate();
  const latestPending = jobRequests[0];
  const [draft, setDraft] = useState<JobRequestDraft>(emptyDraft);
  const transcriptFileInputRef = useRef<HTMLInputElement | null>(null);
  const generateInFlightRef = useRef(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [companiesError, setCompaniesError] = useState<string | null>(null);
  const [generateLoading, setGenerateLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [transcriptUploadLoading, setTranscriptUploadLoading] = useState(false);
  const [transcriptUploadError, setTranscriptUploadError] = useState<
    string | null
  >(null);
  const [highlightCompanyRequired, setHighlightCompanyRequired] =
    useState(false);
  const [highlightLocationsRequired, setHighlightLocationsRequired] =
    useState(false);

  const canGenerate =
    Boolean(user?.id) &&
    Boolean(draft.meeting_transcript.trim()) &&
    Boolean(draft.client.trim()) &&
    draft.selected_location_codes.length > 0;

  const handleTranscriptFilePick = useCallback(async () => {
    const input = transcriptFileInputRef.current;
    const file = input?.files?.[0];
    if (!file) return;

    setTranscriptUploadLoading(true);
    setTranscriptUploadError(null);
    try {
      const extracted = await extractTranscriptText(file);
      setDraft((d) => ({
        ...d,
        meeting_transcript: extracted.trim(),
      }));
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Failed to read file";
      setTranscriptUploadError(msg);
    } finally {
      setTranscriptUploadLoading(false);
      if (input) input.value = "";
    }
  }, []);

  const loadCompanies = useCallback(async () => {
    if (!user?.id) {
      setCompaniesError("You must be signed in to load companies.");
      return;
    }
    setCompaniesLoading(true);
    setCompaniesError(null);
    try {
      const list = await apiJson<Company[]>(
        `/companies?user_uuid=${encodeURIComponent(user.id)}`,
      );
      setCompanies(Array.isArray(list) ? list : []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Failed to load companies";
      setCompaniesError(msg);
      setCompanies([]);
    } finally {
      setCompaniesLoading(false);
    }
  }, [user?.id]);

  const handleGenerate = useCallback(async () => {
    // Sync lock blocks double-tap before React can re-render disabled state.
    if (generateInFlightRef.current || generateLoading) return;

    if (!user?.id) {
      setActionError("You must be signed in.");
      return;
    }
    const meeting_transcript = draft.meeting_transcript.trim();
    if (!meeting_transcript) {
      setActionError("Paste a meeting transcript first.");
      return;
    }
    const client = draft.client.trim();
    if (!client) {
      setActionError(
        "Select a company. This field is required before you can extract a job request.",
      );
      setHighlightCompanyRequired(true);
      return;
    }
    if (draft.selected_location_codes.length === 0) {
      setActionError(
        "Select at least one location. Search Locations is required before you can extract a job request.",
      );
      setHighlightLocationsRequired(true);
      return;
    }
    const salaryMinError = getSalaryAmountError(draft.salary_min);
    const salaryMaxError = getSalaryAmountError(draft.salary_max);
    if (salaryMinError || salaryMaxError) {
      setActionError(salaryMinError ?? salaryMaxError ?? null);
      return;
    }
    const salaryError = getSalaryRangeError(draft.salary_min, draft.salary_max);
    if (salaryError) {
      setActionError(salaryError);
      return;
    }
    const headcountError = getHeadcountError(draft.headcount);
    if (headcountError) {
      setActionError(headcountError);
      return;
    }
    const observation = draft.observations.trim();
    setHighlightCompanyRequired(false);
    setHighlightLocationsRequired(false);
    setActionError(null);

    generateInFlightRef.current = true;
    setGenerateLoading(true);
    try {
      const locationIds = draft.selected_location_codes;
      const countryNames = deriveCountryNamesFromStateCodes(locationIds);
      const country = countryNames.length ? countryNames.join(", ") : undefined;

      const salaryMin = parseUserNumber(draft.salary_min);
      const salaryMax = parseUserNumber(draft.salary_max);
      const headcount = parseUserInteger(draft.headcount);

      const res = await apiJson<JobRequestExtractQueuedResponse>(
        "/jobs/requests/extract",
        {
          method: "POST",
          body: JSON.stringify({
            user_id: user.id,
            meeting_transcript,
            client,
            observation,
            urgency: draft.urgency,
            ...(draft.position_title.trim()
              ? { position_title: draft.position_title.trim() }
              : {}),
            ...(salaryMin != null ? { salary_min: formatUserNumber(salaryMin) } : {}),
            ...(salaryMax != null ? { salary_max: formatUserNumber(salaryMax) } : {}),
            ...(country ? { country } : {}),
            ...(locationIds.length ? { location_ids_list: locationIds } : {}),
            ...(headcount != null ? { headcount: formatUserNumber(headcount) } : {}),
          }),
        },
      );
      pushToast({
        title: res.message?.trim() || "Your request has been submitted.",
        description:
          "Processing continues in the background. You will be notified when it is ready.",
        duration: JOB_REQUEST_SUBMITTED_TOAST.duration,
      });
      setDraft(emptyDraft);
      await refreshJobRequests();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not generate job request";
      setActionError(msg);
    } finally {
      generateInFlightRef.current = false;
      setGenerateLoading(false);
    }
  }, [
    draft,
    generateLoading,
    pushToast,
    refreshJobRequests,
    user?.id,
  ]);

  const headcountError = getHeadcountError(draft.headcount);
  const salaryMinError = getSalaryAmountError(draft.salary_min);
  const salaryMaxError = getSalaryAmountError(draft.salary_max);
  const salaryRangeError =
    salaryMinError || salaryMaxError
      ? null
      : getSalaryRangeError(draft.salary_min, draft.salary_max);

  const companySelectOptions = useMemo(() => {
    const byName = new Map<string, { value: string; label: string }>();
    for (const co of companies) {
      const name = co.company_name?.trim();
      if (name) byName.set(name, { value: name, label: name });
    }
    const current = draft.client.trim();
    if (current && !byName.has(current))
      byName.set(current, { value: current, label: current });
    return [...byName.values()];
  }, [companies, draft.client]);

  return (
    <div className="job-request-page mx-auto max-w-7xl space-y-5">
      {latestPending ? (
        <PendingJobRequestCard
          request={latestPending}
          accepting={acceptingId === latestPending.request_id}
          rejecting={rejectingId === latestPending.request_id}
          otherPendingCount={Math.max(0, jobRequests.length - 1)}
          onOpenNotifications={openNotificationsBell}
          onAccept={() => void acceptJobRequestAndDescribe(latestPending)}
          onReject={() => {
            void (async () => {
              try {
                await rejectJobRequest(latestPending.request_id);
                pushToast({
                  title: "Job request rejected",
                });
              } catch (err: unknown) {
                const msg =
                  err && typeof err === "object" && "message" in err
                    ? String((err as { message: string }).message)
                    : "Failed to reject job request";
                setActionError(msg);
              }
            })();
          }}
        />
      ) : null}

      <div>
        <Card className="rounded-3xl">
          <CardHeader>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-base font-semibold text-[var(--text-primary)]">
                  New Job Request
                </div>
                <div className="text-sm text-[var(--text-muted)]">
                  Submit the form with <strong>Generate Job Request</strong>. The
                  server responds immediately and continues processing in the
                  background.
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="form-panel grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Company * (required)">
                <Select
                  required
                  aria-required
                  value={draft.client}
                  onFocus={() => {
                    void loadCompanies();
                  }}
                  onChange={(e) => {
                    setHighlightCompanyRequired(false);
                    setDraft({ ...draft, client: e.target.value });
                  }}
                  disabled={!user?.id}
                  className={cn(
                    highlightCompanyRequired &&
                      !draft.client.trim() &&
                      "border-red-400 focus:border-red-500 focus:ring-red-400",
                  )}
                >
                  <option value="">
                    {companiesLoading
                      ? "Loading companies…"
                      : "Select company…"}
                  </option>
                  {companySelectOptions.map((c) => (
                    <option key={`${c.value}-${c.label}`} value={c.label}>
                      {c.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Required: pick a company and add a transcript before you send
                  the request.
                </p>
                {companiesError ? (
                  <p className="mt-1 text-xs text-red-600">{companiesError}</p>
                ) : null}
              </Field>

              <Field label="Urgency">
                <Select
                  value={draft.urgency}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      urgency: e.target.value as JobRequestDraft["urgency"],
                    })
                  }
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </Select>
              </Field>

              <Field label="Position title *">
                <Input
                  value={draft.position_title}
                  onChange={(e) =>
                    setDraft({ ...draft, position_title: e.target.value })
                  }
                  placeholder="e.g., Product Designer"
                />
              </Field>

              <Field label="Headcount">
                <Input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={draft.headcount}
                  aria-invalid={headcountError ? true : undefined}
                  className={cn(
                    headcountError &&
                      "border-red-400 focus:border-red-500 focus:ring-red-400",
                  )}
                  onChange={(e) =>
                    setDraft({ ...draft, headcount: e.target.value })
                  }
                />
                {headcountError ? (
                  <p className="mt-1 text-xs text-red-600">{headcountError}</p>
                ) : null}
              </Field>

              <Field label="Salary min">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={draft.salary_min}
                  aria-invalid={salaryMinError ? true : undefined}
                  className={cn(
                    salaryMinError &&
                      "border-red-400 focus:border-red-500 focus:ring-red-400",
                  )}
                  onChange={(e) =>
                    setDraft({ ...draft, salary_min: e.target.value })
                  }
                />
                {salaryMinError ? (
                  <p className="mt-1 text-xs text-red-600">{salaryMinError}</p>
                ) : null}
              </Field>
              <Field label="Salary max">
                <Input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={draft.salary_max}
                  aria-invalid={
                    salaryMaxError || salaryRangeError ? true : undefined
                  }
                  className={cn(
                    (salaryMaxError || salaryRangeError) &&
                      "border-red-400 focus:border-red-500 focus:ring-red-400",
                  )}
                  onChange={(e) =>
                    setDraft({ ...draft, salary_max: e.target.value })
                  }
                />
                {salaryMaxError || salaryRangeError ? (
                  <p className="mt-1 text-xs text-red-600">
                    {salaryMaxError ?? salaryRangeError}
                  </p>
                ) : null}
              </Field>

              <Field label="Search Locations *" full>
                <LocationSelector
                  value={draft.selected_location_codes}
                  onChange={(codes) => {
                    setHighlightLocationsRequired(false);
                    setDraft({ ...draft, selected_location_codes: codes });
                  }}
                  error={
                    highlightLocationsRequired &&
                    draft.selected_location_codes.length === 0
                      ? "At least one location is required."
                      : undefined
                  }
                />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  Click to open the location picker and choose countries or
                  states for sourcing.
                </p>
              </Field>

              <Field label="Observations (optional)" full>
                <Textarea
                  rows={3}
                  placeholder="Notes from the client call…"
                  value={draft.observations}
                  onChange={(e) => setDraft({ ...draft, observations: e.target.value })}
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  If provided, sent as the{" "}
                  <span className="font-medium text-[var(--text-secondary)]">observation</span> field;
                  otherwise an empty string is sent.
                </p>
              </Field>
            </div>

            <div className="form-panel mt-5 flex min-w-0 flex-col">
              <div className="mb-2 flex min-h-9 items-start justify-between gap-2">
                <div className="pt-1 text-sm font-semibold leading-none text-[var(--text-primary)]">
                  Meeting transcript*
                </div>
                <div className="flex items-start gap-2">
                  <input
                    ref={transcriptFileInputRef}
                    type="file"
                    accept=".txt,.pdf,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={() => void handleTranscriptFilePick()}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => transcriptFileInputRef.current?.click()}
                    disabled={transcriptUploadLoading}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {transcriptUploadLoading ? "Uploading…" : "Upload"}
                  </Button>
                </div>
              </div>
              <Textarea
                rows={10}
                placeholder="Paste meeting transcript here…"
                value={draft.meeting_transcript}
                onChange={(e) =>
                  setDraft({ ...draft, meeting_transcript: e.target.value })
                }
                className="min-h-72"
              />
              {transcriptUploadError ? (
                <p className="mt-2 text-xs text-red-600">
                  {transcriptUploadError}
                </p>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Upload a `.txt`, `.pdf`, or `.docx` file to auto-fill the
                  transcript.
                </p>
              )}
            </div>

            {actionError ? (
              <p className="mt-4 text-sm text-red-600">{actionError}</p>
            ) : null}

            <div className="toast-shift-left mt-5 flex flex-wrap items-center justify-end gap-3">
              <Button
                variant="primary"
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generateLoading || !canGenerate}
                aria-busy={generateLoading}
              >
                {generateLoading ? "Sending…" : "Generate Job Request"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  full,
  right,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <label className={full ? "sm:col-span-2" : undefined}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="form-field-label">{label}</div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
      {children}
    </label>
  );
}

async function extractTranscriptText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop() : "";

  if (file.type.startsWith("text/") || ext === "txt") {
    return await file.text();
  }

  if (file.type === "application/pdf" || ext === "pdf") {
    const ab = await file.arrayBuffer();
    const text = await extractPdfText(ab);
    if (!text.trim()) throw new Error("No readable text found in this PDF.");
    return text;
  }

  if (
    ext === "docx" ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const ab = await file.arrayBuffer();
    const { extractRawText } = await import("mammoth");
    const res = await extractRawText({ arrayBuffer: ab });
    const text = String(res?.value ?? "");
    if (!text.trim()) throw new Error("No readable text found in this DOCX.");
    return text;
  }

  if (ext === "doc") {
    throw new Error("`.doc` is not supported. Please upload `.docx` instead.");
  }

  throw new Error("Unsupported file. Please upload `.txt`, `.pdf`, or `.docx`.");
}

async function extractPdfText(arrayBuffer: ArrayBuffer): Promise<string> {
  // Vite's import-analysis cannot parse pdfjs-dist's prebundled `build/pdf.mjs`; skip static analysis.
  const pdfjsLib = await import(/* @vite-ignore */ "pdfjs-dist");
  const workerUrl = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  const pdf = await loadingTask.promise;

  let out = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((it) => ("str" in it ? String(it.str) : ""))
      .filter(Boolean)
      .join(" ");
    out += (out ? "\n\n" : "") + pageText;
  }

  return out;
}
