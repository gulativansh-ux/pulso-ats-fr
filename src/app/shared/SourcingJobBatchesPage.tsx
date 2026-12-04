import { CalendarDays, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../ui/Button";
import { cn } from "../ui/cn";

type SourcingRun = {
  id: number;
  job_id: number;
  initiated_by_user_uuid?: string;
  max_candidates?: number;
  external_status?: string | null;
  status?: string | null;
  error_message?: string | null;
  created_at?: string;
};

type SourcingRunsResponse = {
  runs?: SourcingRun[];
};

const IN_PROGRESS_POLL_INTERVAL_MS = 30000;

function statusClassName(status: string | null | undefined): string {
  const normalized = (status ?? "").trim().toLowerCase();
  if (normalized === "processed") return "batch-status-pill--processed";
  if (normalized === "started" || normalized === "processing") {
    return "batch-status-pill--progress";
  }
  if (normalized === "failed" || normalized === "error") {
    return "batch-status-pill--failed";
  }
  return "batch-status-pill--neutral";
}

function formatDate(value: string | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function titleCaseStatus(status: string | null | undefined): string {
  const normalized = (status ?? "").trim().toLowerCase();
  if (!normalized) return "Unknown";
  if (normalized === "failed" || normalized === "error") return "Manually Failed";
  return normalized
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function SourcingJobBatchesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [runs, setRuns] = useState<SourcingRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const effectiveUserUuid = useMemo(() => user?.id ?? "", [user?.id]);

  const fetchRuns = useCallback(
    async (showSpinner: boolean) => {
      if (!effectiveUserUuid) return;
      if (showSpinner) {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await apiJson<SourcingRunsResponse>(
          `/sourcing/jobs/batches?user_uuid=${encodeURIComponent(effectiveUserUuid)}`,
        );
        setRuns(Array.isArray(res?.runs) ? res.runs : []);
      } catch (err: any) {
        setError(err?.message ?? "Failed to load sourcing batches");
      } finally {
        setLoading(false);
      }
    },
    [effectiveUserUuid],
  );

  useEffect(() => {
    void fetchRuns(true);
  }, [fetchRuns]);

  useEffect(() => {
    const hasInProgress = runs.some((run) => {
      const status = (run.status ?? run.external_status ?? "").toLowerCase();
      return status !== "processed" && status !== "failed" && status !== "error";
    });
    if (!hasInProgress) return;
    const timer = window.setInterval(() => {
      void fetchRuns(false);
    }, IN_PROGRESS_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [fetchRuns, runs]);

  return (
    <div className="sourcing-batches-page">
      <div className="sourcing-batches-shell">
        <div className="sourcing-batches-shell__header">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-[var(--text-primary)]">
                Browse Batches
              </h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                View and manage all your sourcing batches.
              </p>
            </div>
            <Button type="button" onClick={() => navigate("/jobs")}>
              Initiate batch
            </Button>
          </div>
        </div>

        <div className="sourcing-batches-shell__body space-y-4">
          {error ? (
            <div className="sourcing-batches-alert">{error}</div>
          ) : null}

          {loading ? (
            <div className="form-panel flex items-center justify-center py-16 text-sm text-[var(--text-muted)]">
              Loading batches...
            </div>
          ) : runs.length === 0 ? (
            <div className="form-panel flex flex-col items-center justify-center gap-3 py-16 text-center">
              <p className="text-sm text-[var(--text-muted)]">No batches found.</p>
              <Button type="button" variant="secondary" onClick={() => navigate("/jobs")}>
                Go to Jobs and initiate batch
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {runs.map((run) => {
                const runStatus = (run.status ?? "").trim().toLowerCase();
                const isProcessed = runStatus === "processed";
                return (
                  <button
                    key={run.id}
                    type="button"
                    className={cn(
                      "batch-card",
                      !isProcessed && "batch-card--static",
                    )}
                    onClick={() => {
                      if (!isProcessed) return;
                      navigate("/candidates", {
                        state: {
                          kanbanJob: {
                            job_id: String(run.job_id),
                            job_title: `Job #${run.job_id}`,
                            client: "Sourced from LinkedIn",
                          },
                        },
                      });
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-xl font-semibold leading-tight text-[var(--text-primary)]">
                              Batch {run.id}
                            </span>
                            <span className="text-sm text-[var(--text-muted)]">
                              LinkedIn Sourcing
                            </span>
                          </div>
                          <div className="mt-5 grid gap-5 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <div className="form-field-label uppercase tracking-wide">
                                Max candidates
                              </div>
                              <div className="text-sm font-semibold leading-normal text-[var(--text-primary)]">
                                {run.max_candidates ?? "—"}
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              <div className="form-field-label uppercase tracking-wide">
                                Created
                              </div>
                              <div className="flex items-center gap-1.5 text-sm font-medium leading-normal text-[var(--text-secondary)]">
                                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                                {formatDate(run.created_at)}
                              </div>
                            </div>
                          </div>
                          {run.error_message ? (
                            <div className="sourcing-batches-batch-error">
                              {run.error_message}
                            </div>
                          ) : null}
                        </div>
                        <div className="ml-auto flex shrink-0 items-center gap-2.5 self-center">
                          <span
                            className={cn(
                              "batch-status-pill",
                              statusClassName(run.status),
                            )}
                          >
                            {titleCaseStatus(run.status)}
                          </span>
                          {isProcessed ? (
                            <span className="rounded-full p-1.5 text-[var(--text-muted)]">
                              <ChevronRight className="h-5 w-5" aria-hidden />
                            </span>
                          ) : null}
                        </div>
                      </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
