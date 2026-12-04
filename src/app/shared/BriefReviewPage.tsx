import { ArrowLeft, ArrowRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { apiJson } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../ui/Button";
import { cn } from "../ui/cn";
import { useToast } from "../ui/Toast";

/** Passed by the Improve JD modal once the recruiter has chosen the feedback. */
export type BriefReviewState = {
  jobId: string;
  jobTitle: string;
  feedbackIds: number[];
  /** What was picked, shown in the Source panel beside the proposals. */
  sources: { id: number; title: string; said: string; wants: string | null }[];
};

type JdBlock = { i: number; tag: string; text: string };

type JdChange = {
  feedback_id: number | null;
  op: string;
  block: number | null;
  text: string | null;
  reason: string | null;
};

type JdDraft = {
  job_id: number;
  jd_version: number;
  jd_hash: string;
  blocks: JdBlock[];
  changes: JdChange[];
  skipped: JdChange[];
};

const HEADINGS = new Set(["h1", "h2", "h3", "h4"]);

export function BriefReviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { push: pushToast } = useToast();
  const state = location.state as BriefReviewState | null;

  const [draft, setDraft] = useState<JdDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Nothing is applied until it is explicitly accepted.
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  // Off by default: a sourcing run spends money and goes out to LinkedIn, so
  // it is opted into rather than out of.
  const [alsoSource, setAlsoSource] = useState(false);
  const [sourcing, setSourcing] = useState<{
    maxCandidates: number;
    locationIds: number[];
  } | null>(null);
  // Also off by default, and for the same reason: it spends a model call per
  // candidate already on the job.
  const [alsoRescore, setAlsoRescore] = useState(false);
  const [eligible, setEligible] = useState(0);
  const draftedRef = useRef(false);

  const backToJob = useCallback(() => {
    navigate(
      state?.jobId ? `/candidates?jobId=${encodeURIComponent(state.jobId)}` : "/candidates",
    );
  }, [navigate, state?.jobId]);

  // One draft per visit. The call costs money, so a re-render must not repeat it.
  useEffect(() => {
    if (!state?.jobId || !state.feedbackIds?.length || !user?.id) {
      setLoading(false);
      return;
    }
    if (draftedRef.current) return;
    draftedRef.current = true;
    apiJson<JdDraft>(`/jobs/${state.jobId}/jd-draft`, {
      method: "POST",
      body: JSON.stringify({ feedback_ids: state.feedbackIds, user_uuid: user.id }),
    })
      .then(setDraft)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Could not draft changes"),
      )
      .finally(() => setLoading(false));
  }, [state?.jobId, state?.feedbackIds, user?.id]);

  // What a fresh search would need. Absent, the job has no sourcing count set
  // and the option is not offered.
  useEffect(() => {
    if (!state?.jobId) return;
    apiJson<{
      job?: { agent_candidates_count?: number | null; location_ids_list?: number[] | null };
    }>(`/jobs/${state.jobId}/full`)
      .then((d) => {
        const n = d?.job?.agent_candidates_count;
        if (typeof n === "number" && n > 0) {
          setSourcing({ maxCandidates: n, locationIds: d?.job?.location_ids_list ?? [] });
        }
      })
      .catch(() => {
        // Without it the checkbox stays hidden; the apply is unaffected.
      });
  }, [state?.jobId]);

  // How many candidates a re-score would cover. Zero hides the option.
  useEffect(() => {
    if (!state?.jobId) return;
    apiJson<{ eligible?: number }>(`/jobs/${state.jobId}/rescore`)
      .then((d) => setEligible(d?.eligible ?? 0))
      .catch(() => {
        // Same as above: the option just stays hidden.
      });
  }, [state?.jobId]);

  const blockById = useMemo(() => {
    const m = new Map<number, JdBlock>();
    for (const b of draft?.blocks ?? []) m.set(b.i, b);
    return m;
  }, [draft]);

  /** The heading a block sits under, so a change can say where it lands. */
  const sectionFor = useCallback(
    (block: number | null) => {
      if (typeof block !== "number" || !draft) return null;
      let section: string | null = null;
      for (const b of draft.blocks) {
        if (b.i > block) break;
        if (HEADINGS.has(b.tag)) section = b.text;
      }
      return section;
    },
    [draft],
  );

  /** Where a proposal came from, numbered as the Source panel numbers it. */
  const sourceByFeedbackId = useMemo(() => {
    const m = new Map<number, { n: number; title: string }>();
    (state?.sources ?? []).forEach((s, i) => m.set(s.id, { n: i + 1, title: s.title }));
    return m;
  }, [state?.sources]);

  const changes = draft?.changes ?? [];
  const nextVersion = (draft?.jd_version ?? 1) + 1;
  const acceptedCount = accepted.size;

  const setAll = (on: boolean) =>
    setAccepted(on ? new Set(changes.map((_, i) => i)) : new Set());

  const toggle = (idx: number, on: boolean) =>
    setAccepted((prev) => {
      const next = new Set(prev);
      if (on) next.add(idx);
      else next.delete(idx);
      return next;
    });

  const handleApply = async () => {
    if (!draft || acceptedCount === 0) return;
    setBusy(true);
    setError(null);
    try {
      const picked = changes.filter((_, i) => accepted.has(i));
      const res = await apiJson<{ version: number }>(
        `/jobs/${state?.jobId}/jd-apply`,
        {
          method: "POST",
          body: JSON.stringify({
            jd_hash: draft.jd_hash,
            user_uuid: user?.id ?? "",
            changes: picked.map((c) => ({
              feedback_id: c.feedback_id,
              op: c.op,
              block: c.block,
              text: c.text,
            })),
          }),
        },
      );
      pushToast({
        title: `Brief updated to v${res?.version ?? nextVersion}`,
        description: alsoRescore
          ? "New candidates are rated against it. The ones already here are being re-scored, which may move them in or out of Underrated."
          : "New candidates are rated against it. Ratings already given are not recalculated.",
      });

      if (alsoRescore && eligible > 0) {
        // Same contract as the sourcing call below: the brief is already saved,
        // so a re-score that did not start must not read as a failed apply.
        try {
          await apiJson<unknown>(`/jobs/${state?.jobId}/rescore`, {
            method: "POST",
            body: JSON.stringify({ user_uuid: user?.id ?? "" }),
          });
        } catch (e) {
          pushToast({
            title: "Brief saved, re-scoring did not start",
            description:
              e instanceof Error ? e.message : "Start it from the job when ready.",
          });
        }
      }

      if (alsoSource && sourcing) {
        // Never fails the apply: the brief is already saved, and a search that
        // did not start is a smaller problem than pretending it did.
        try {
          await apiJson<unknown>("/sourcing/jobs/start/queue", {
            method: "POST",
            body: JSON.stringify({
              job_id: Number(state?.jobId),
              max_candidates: sourcing.maxCandidates,
              user_uuid: user?.id ?? "",
              selected_location: sourcing.locationIds,
            }),
          });
          pushToast({
            title: "Sourcing started",
            description: `Searching for ${sourcing.maxCandidates} candidates against v${
              res?.version ?? nextVersion
            }.`,
          });
        } catch (e) {
          pushToast({
            title: "Brief saved, sourcing did not start",
            description:
              e instanceof Error ? e.message : "Start a search from the job when ready.",
          });
        }
      }

      backToJob();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update the brief");
    } finally {
      setBusy(false);
    }
  };

  if (!state?.jobId || !state.feedbackIds?.length) {
    return (
      <div className="brief-review">
        <div className="kanban-state-panel">
          <p className="kanban-state-panel__title">Nothing to review</p>
          <div className="kanban-state-panel__hint">
            Pick the feedback to draft from on the job first.
          </div>
          <Button className="mt-3" onClick={backToJob}>
            Back to the job
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="brief-review">
      <header className="brief-review__head">
        <div>
          <button type="button" className="brief-review__back" onClick={backToJob}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Feedback · {state.jobTitle}
          </button>
          <h1 className="brief-review__title">Review proposed changes</h1>
          <p className="brief-review__sub">
            From {state.sources.length} piece
            {state.sources.length === 1 ? "" : "s"} of client feedback
          </p>
        </div>
        {draft ? (
          <div className="brief-review__versions">
            <span className="brief-review__chip brief-review__chip--now">
              v{draft.jd_version}
            </span>
            current brief
            <ArrowRight className="h-4 w-4" aria-hidden />
            <span className="brief-review__chip brief-review__chip--next">
              v{nextVersion}
            </span>
            after approval
          </div>
        ) : null}
      </header>

      {error ? <div className="brief-review__error">{error}</div> : null}

      {loading ? (
        <div className="kanban-state-panel">
          <p className="kanban-state-panel__title">Reading the feedback…</p>
          <div className="kanban-state-panel__hint">
            One call covers everything you picked, so edits stay consistent.
          </div>
        </div>
      ) : (
        <main className="brief-review__body">
          <section className="brief-review__panel brief-review__source">
            <div className="brief-review__panel-head">
              <h2 className="brief-review__panel-title">Source</h2>
            </div>
            <div className="brief-review__source-list">
              <p className="brief-review__source-hint">
                What the proposals were drawn from.
              </p>
              {state.sources.map((s, i) => (
                <article key={s.id} className="brief-review__source-item">
                  <div className="brief-review__source-meta">
                    <span className="brief-review__num">{i + 1}</span>
                    {s.title}
                  </div>
                  {s.said ? <p className="brief-review__said">{s.said}</p> : null}
                  {s.wants ? (
                    <p className="brief-review__wants">{s.wants}</p>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          <section className="brief-review__changes">
            <div className="brief-review__changes-head">
              <h2 className="brief-review__panel-title">
                {changes.length} proposed change
                {changes.length === 1 ? "" : "s"}
              </h2>
              {changes.length > 0 ? (
                <div className="brief-review__bulk">
                  <Button size="sm" variant="secondary" onClick={() => setAll(true)}>
                    Accept all
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setAll(false)}>
                    Dismiss all
                  </Button>
                </div>
              ) : null}
            </div>

            {changes.length === 0 ? (
              <div className="kanban-state-panel">
                <p className="kanban-state-panel__title">No changes proposed</p>
                <div className="kanban-state-panel__hint">
                  The brief already covers this feedback, or there was nothing in
                  it to act on.
                </div>
              </div>
            ) : (
              changes.map((c, idx) => {
                const target =
                  typeof c.block === "number" ? blockById.get(c.block) : undefined;
                const on = accepted.has(idx);
                const section = sectionFor(c.block);
                return (
                  <article
                    key={`${c.feedback_id}-${idx}`}
                    className={cn(
                      "brief-review__card",
                      on && "brief-review__card--on",
                    )}
                  >
                    <div className="brief-review__card-head">
                      <span className="brief-review__num">{idx + 1}</span>
                      <span className="brief-review__kind">
                        {c.op === "replace" ? "Change" : "Add"}
                      </span>
                      {section ? (
                        <span className="brief-review__section">in {section}</span>
                      ) : null}
                    </div>

                    {/* A replace reads old then new, because the new line
                        takes the old one's place. An add reads new then where,
                        because the wording is the point and the anchor is
                        where it lands. */}
                    {c.op === "replace" ? (
                      <>
                        {target ? (
                          <div className="brief-review__row brief-review__row--now">
                            <span className="brief-review__row-label">Now</span>
                            <span className="brief-review__row-text">
                              {target.text}
                            </span>
                          </div>
                        ) : null}
                        <div className="brief-review__row brief-review__row--new">
                          <span className="brief-review__row-label">New</span>
                          <span className="brief-review__row-text">{c.text}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="brief-review__row brief-review__row--new">
                          <span className="brief-review__row-label">Add</span>
                          <span className="brief-review__row-text">{c.text}</span>
                        </div>
                        {target ? (
                          <div className="brief-review__row brief-review__row--anchor">
                            <span className="brief-review__row-label">After</span>
                            <span className="brief-review__row-text">
                              {target.text}
                            </span>
                          </div>
                        ) : null}
                      </>
                    )}

                    {c.feedback_id !== null &&
                    sourceByFeedbackId.has(c.feedback_id) ? (
                      <p className="brief-review__origin">
                        <span className="brief-review__num brief-review__num--sm">
                          {sourceByFeedbackId.get(c.feedback_id)!.n}
                        </span>
                        {sourceByFeedbackId.get(c.feedback_id)!.title}
                      </p>
                    ) : null}

                    <div className="brief-review__card-foot">
                      <span
                        className={cn(
                          "brief-review__status",
                          on && "brief-review__status--on",
                        )}
                      >
                        {on ? `Will apply in v${nextVersion}` : "Dismissed"}
                      </span>
                      <div className="brief-review__card-actions">
                        <Button
                          size="sm"
                          variant={on ? "ghost" : "secondary"}
                          disabled={busy}
                          onClick={() => toggle(idx, false)}
                        >
                          Dismiss
                        </Button>
                        <Button
                          size="sm"
                          variant={on ? "primary" : "secondary"}
                          disabled={busy}
                          onClick={() => toggle(idx, true)}
                        >
                          Accept
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}

            {draft?.skipped?.length ? (
              <p className="brief-review__skipped">
                <strong>Not used:</strong>{" "}
                {draft.skipped.map((s, i) => (
                  <span key={i}>
                    {i > 0 ? " · " : ""}
                    {s.reason}
                  </span>
                ))}
              </p>
            ) : null}
          </section>
        </main>
      )}

      {changes.length > 0 ? (
        <footer className="brief-review__foot">
          <span className="brief-review__foot-info">
            <strong>{acceptedCount} accepted</strong> ·{" "}
            {changes.length - acceptedCount} dismissed · saves as v{nextVersion}
          </span>
          <div className="brief-review__opts">
            {sourcing ? (
              <label className="brief-review__opt">
                <input
                  type="checkbox"
                  checked={alsoSource}
                  disabled={busy}
                  onChange={(e) => setAlsoSource(e.target.checked)}
                />
                Run a fresh agent search ({sourcing.maxCandidates} candidates)
              </label>
            ) : null}
            {eligible > 0 ? (
              <label className="brief-review__opt">
                <input
                  type="checkbox"
                  checked={alsoRescore}
                  disabled={busy}
                  onChange={(e) => setAlsoRescore(e.target.checked)}
                />
                Re-score the {eligible} candidate{eligible === 1 ? "" : "s"} already on
                this job
              </label>
            ) : null}
          </div>
          <div className="brief-review__foot-actions">
            <Button variant="ghost" onClick={backToJob} disabled={busy}>
              Save for later
            </Button>
            <Button
              onClick={() => void handleApply()}
              disabled={busy || acceptedCount === 0}
            >
              {busy ? "Applying…" : `Apply and create v${nextVersion}`}
            </Button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
