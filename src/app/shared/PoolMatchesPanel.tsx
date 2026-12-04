import { AlertTriangle, ChevronDown, ChevronUp, Loader2, Sparkles, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addPoolMatch,
  dismissPoolMatch,
  getPoolMatchRun,
  listPoolMatches,
  startPoolMatchRun,
  type PoolMatch,
  type PoolMatchList,
  type PoolMatchRun,
} from "../api/poolMatches";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { cn } from "../ui/cn";
import { applicationStatusPillModifier, formatApplicationStatusLabel } from "./applicationStatus";
import { CandidateAvatarImg } from "./CandidateAvatarImg";
import { RatingStarsDisplay } from "./RatingStarsDisplay";
import "../../styles/pool-matches.css";

/** Same cadence as the re-score banner. */
const POLL_MS = 5000;

type PoolMatchesPanelProps = {
  jobId: string;
  /** Called after someone is added, so the board's columns pick them up. */
  onCandidateAdded: () => void;
  /** Open a candidate's profile; jobId is the job that row belongs to. */
  onOpenProfile: (candidateId: number, jobId: number) => void;
};

function errorMessage(err: unknown, fallback: string): string {
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

function progressText(run: PoolMatchRun): string {
  if (run.profiles_shortlisted === 0) {
    return run.profiles_embedded > 0
      ? `Preparing profiles… ${run.profiles_embedded} updated so far.`
      : "Comparing your pool with this job…";
  }
  const done = run.profiles_evaluated + run.evaluations_failed;
  return `Rating the ${run.profiles_shortlisted} closest against the brief — ${done} of ${run.profiles_shortlisted} done.`;
}

export function PoolMatchesPanel({ jobId, onCandidateAdded, onOpenProfile }: PoolMatchesPanelProps) {
  const { push: pushToast } = useToast();
  const [data, setData] = useState<PoolMatchList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [busyMatchId, setBusyMatchId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const pollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const run = data?.run ?? null;
  const running = run?.status === "running";

  const load = useCallback(async () => {
    try {
      const next = await listPoolMatches(jobId);
      setData(next);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load potential fits."));
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    setData(null);
    setLoading(true);
    setExpanded(new Set());
    void load();
  }, [load]);

  // While a run is going, poll the cheap progress endpoint; reload the list once it ends.
  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    const tick = () => {
      getPoolMatchRun(jobId)
        .then((next) => {
          if (cancelled) return;
          if (next.status === "running") {
            setData((prev) => (prev ? { ...prev, run: next } : prev));
            pollTimer.current = setTimeout(tick, POLL_MS);
          } else {
            void load();
          }
        })
        .catch(() => {
          if (!cancelled) pollTimer.current = setTimeout(tick, POLL_MS);
        });
    };
    pollTimer.current = setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [running, jobId, load]);

  const findMatches = async () => {
    setStarting(true);
    try {
      const started = await startPoolMatchRun(jobId);
      // The last finished run's matches stay listed while this one works.
      setData((prev) => (prev ? { ...prev, run: started } : prev));
      // The run may already have finished (small pools); the list tells.
      void load();
    } catch (err) {
      pushToast({ title: "Could not find matches", description: errorMessage(err, "Please try again.") });
    } finally {
      setStarting(false);
    }
  };

  const addToJob = async (match: PoolMatch) => {
    setBusyMatchId(match.match_id);
    try {
      const result = await addPoolMatch(jobId, match.match_id);
      pushToast({ title: "Added to this job", description: result.message });
      onCandidateAdded();
      await load();
    } catch (err) {
      pushToast({ title: "Could not add candidate", description: errorMessage(err, "Please try again.") });
      await load();
    } finally {
      setBusyMatchId(null);
    }
  };

  const dismiss = async (match: PoolMatch) => {
    setBusyMatchId(match.match_id);
    try {
      await dismissPoolMatch(jobId, match.match_id);
      setData((prev) =>
        prev ? { ...prev, matches: prev.matches.filter((m) => m.match_id !== match.match_id) } : prev,
      );
    } catch (err) {
      pushToast({ title: "Could not dismiss", description: errorMessage(err, "Please try again.") });
    } finally {
      setBusyMatchId(null);
    }
  };

  const toggleExpanded = (matchId: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(matchId)) next.delete(matchId);
      else next.add(matchId);
      return next;
    });

  if (loading) {
    return (
      <div className="kanban-state-panel">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        <p className="kanban-state-panel__title">Loading potential fits…</p>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="kanban-state-panel">
        <p className="kanban-state-panel__title">Could not load potential fits</p>
        <div className="kanban-state-panel__hint">{loadError}</div>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const matches = data?.matches ?? [];

  return (
    <div className="pool-matches">
      <section className="pool-matches__head">
        <div>
          <h2 className="pool-matches__title">Potential fits from your pool</h2>
          <p className="pool-matches__subtitle">
            People already in the ATS who look close to this job, rated against its brief.
            Withdrawn candidates, people already on this job and anyone with an accepted offer
            are left out.
          </p>
        </div>
        <Button onClick={() => void findMatches()} disabled={starting || running}>
          {starting || running ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden />
          )}
          <span>{run?.run_id ? "Find matches again" : "Find matches"}</span>
        </Button>
      </section>

      {running && run ? (
        <div className="rescore-banner" role="status">
          <Loader2 className="rescore-banner__icon animate-spin" aria-hidden />
          <div className="rescore-banner__text">
            <p className="rescore-banner__title">Finding matches</p>
            <p className="rescore-banner__detail">{progressText(run)}</p>
          </div>
        </div>
      ) : null}

      {run?.status === "failed" ? (
        <div className="pool-matches__notice pool-matches__notice--error" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            The last run failed{run.error_message ? `: ${run.error_message}` : "."} Start it again
            to retry.
          </span>
        </div>
      ) : null}

      {!running && run?.stale ? (
        <div className="pool-matches__notice" role="status">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          <span>The brief changed after these results. Find matches again to rate against it.</span>
        </div>
      ) : null}

      {!run?.run_id ? (
        <div className="kanban-state-panel">
          <p className="kanban-state-panel__title">No matches yet</p>
          <div className="kanban-state-panel__hint">
            Find matches compares everyone in your pool with this job and rates the closest
            against its brief. It takes a minute or two.
          </div>
        </div>
      ) : !running && matches.length === 0 && run.status === "done" ? (
        <div className="kanban-state-panel">
          <p className="kanban-state-panel__title">Nobody to suggest</p>
          <div className="kanban-state-panel__hint">
            No one in the pool is left to suggest for this job.
          </div>
        </div>
      ) : null}

      {matches.length > 0 ? (
        <ul className="pool-matches__list">
          {matches.map((match) => (
            <PoolMatchCard
              key={match.match_id}
              match={match}
              jobId={jobId}
              minRating={data?.min_rating ?? 0}
              busy={busyMatchId === match.match_id}
              expanded={expanded.has(match.match_id)}
              onToggle={() => toggleExpanded(match.match_id)}
              onAdd={() => void addToJob(match)}
              onDismiss={() => void dismiss(match)}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type PoolMatchCardProps = {
  match: PoolMatch;
  jobId: string;
  /** Add to job is offered from this rating up. */
  minRating: number;
  busy: boolean;
  expanded: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onDismiss: () => void;
  onOpenProfile: (candidateId: number, jobId: number) => void;
};

function PoolMatchCard({
  match,
  jobId,
  minRating,
  busy,
  expanded,
  onToggle,
  onAdd,
  onDismiss,
  onOpenProfile,
}: PoolMatchCardProps) {
  const name = match.name?.trim() || "Unnamed candidate";
  const added = match.added_candidate_id != null;
  const evaluated = match.rating != null;
  const canAdd = match.rating != null && match.rating >= minRating;
  const profileJobId = match.jobs.find((j) => j.candidate_id === match.profile_candidate_id)?.job_id;

  return (
    <li className={cn("pool-match", added && "pool-match--added")}>
      <div className="pool-match__main">
        <CandidateAvatarImg
          src={match.profile_image_url}
          alt={name}
          className="pool-match__avatar"
          fallback={
            <div className="pool-match__avatar pool-match__avatar--fallback">
              <UserRound className="h-4 w-4" aria-hidden />
            </div>
          }
        />

        <div className="pool-match__body">
          <div className="pool-match__name-row">
            <span className="pool-match__name">{name}</span>
            {evaluated ? (
              <span className="pool-match__rating" title={`Rated ${match.rating} / 5 for this job`}>
                <RatingStarsDisplay value={match.rating ?? 0} sizeClass="h-3.5 w-3.5" />
                <span className="pool-match__rating-value">{match.rating?.toFixed(1)}</span>
              </span>
            ) : null}
          </div>

          <div className="pool-match__chips">
            {match.seniority ? <span className="pool-match__chip">{match.seniority}</span> : null}
            {match.location_country ? (
              <span className="pool-match__chip">{match.location_country}</span>
            ) : null}
            {match.rejected_elsewhere ? (
              <span className="pool-match__chip pool-match__chip--warn">Rejected for another job</span>
            ) : null}
            {match.stale ? (
              <span className="pool-match__chip pool-match__chip--warn">Rated against an older brief</span>
            ) : null}
          </div>

          {match.jobs.length > 0 ? (
            <ul className="pool-match__jobs" aria-label="Jobs this candidate is on">
              {match.jobs.map((job) => (
                <li key={job.candidate_id} className="pool-match__job">
                  <span className="pool-match__job-title">
                    {job.job_title || "Untitled job"}
                    {job.client ? <span className="pool-match__job-client"> · {job.client}</span> : null}
                  </span>
                  <span
                    className={cn(
                      "candidate-application-status-pill",
                      applicationStatusPillModifier(job.application_status),
                    )}
                  >
                    {formatApplicationStatusLabel(job.application_status)}
                  </span>
                  {job.rejection_reason ? (
                    <span className="pool-match__job-reason">{job.rejection_reason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {match.eval_error ? (
            <p className="pool-match__error">Couldn't evaluate: {match.eval_error}</p>
          ) : null}

          {match.summary ? (
            <div
              className="candidate-details-summary-html pool-match__summary"
              dangerouslySetInnerHTML={{ __html: match.summary }}
            />
          ) : null}

          {match.evaluation ? (
            <>
              <button type="button" className="pool-match__toggle" onClick={onToggle}>
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                )}
                {expanded ? "Hide evaluation" : "Show evaluation"}
              </button>
              {expanded ? (
                <div
                  className="candidate-eval-prose pool-match__evaluation"
                  dangerouslySetInnerHTML={{ __html: match.evaluation }}
                />
              ) : null}
            </>
          ) : null}
        </div>

        <div className="pool-match__actions">
          {added ? (
            <>
              <span className="pool-match__added">Added to this job</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onOpenProfile(match.added_candidate_id as number, Number(jobId))}
              >
                Open on this job
              </Button>
            </>
          ) : (
            <>
              {canAdd ? (
                <Button size="sm" onClick={onAdd} disabled={busy}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                  Add to job
                </Button>
              ) : evaluated ? (
                <span className="pool-match__below">Rated below {minRating.toFixed(1)}</span>
              ) : null}
              <Button size="sm" variant="ghost" onClick={onDismiss} disabled={busy}>
                Dismiss
              </Button>
              {match.profile_candidate_id != null && profileJobId != null ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenProfile(match.profile_candidate_id as number, profileJobId)}
                >
                  View profile
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </li>
  );
}
