import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import type { BriefReviewState } from "./BriefReviewPage";
import { Button } from "../ui/Button";
import { cn } from "../ui/cn";
import { Modal, ModalFooter } from "../ui/Modal";

/** Feedback that can still shape the brief. */
export type JdSourceNote = {
  id: number;
  kind: string;
  title: string | null;
  candidateName: string | null;
  rejectionNote: string;
  jobNote: string | null;
  createdAt: string;
};

/** How a piece of feedback is named on a proposal that came from it. */
export function feedbackLabel(n: {
  kind: string;
  title: string | null;
  candidateName: string | null;
}): string {
  if (n.kind === "rejection") {
    return `${n.candidateName || "Unknown candidate"} rejected`;
  }
  return n.title || (n.kind === "transcript" ? "Client call" : "Client note");
}

type Props = {
  open: boolean;
  jobId: string;
  jobTitle: string;
  notes: JdSourceNote[];
  onClose: () => void;
};

// One draft is a single AI call, so the server caps how much feedback it will
// carry — JD_DRAFT_MAX_FEEDBACK in app/schemas/jobs.py. Sending more is a 422,
// so the selection is held to the same limit rather than failing on submit.
const MAX_SELECTED = 25;

export function JdImproveModal({
  open,
  jobId,
  jobTitle,
  notes,
  onClose,
}: Props) {
  const navigate = useNavigate();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Start clean each time it opens; a stale selection would target the wrong job.
  useEffect(() => {
    if (open) return;
    setSelectedIds([]);
  }, [open]);

  const selectableCount = Math.min(notes.length, MAX_SELECTED);
  const atCap = selectedIds.length >= MAX_SELECTED;

  // The draft call and the review live on their own screen: a page of proposals
  // with their before and after does not fit a dialog.
  const goToReview = () => {
    if (selectedIds.length === 0) return;
    const picked = notes.filter((n) => selectedIds.includes(n.id));
    const state: BriefReviewState = {
      jobId,
      jobTitle,
      feedbackIds: selectedIds,
      sources: picked.map((n) => ({
        id: n.id,
        title: feedbackLabel(n),
        // A rejection's words are one or two sentences worth reading. A
        // transcript's are the whole call, which the title already stands for
        // and the extracted asks below already summarise.
        said: n.kind === "rejection" ? n.rejectionNote : "",
        wants: n.jobNote,
      })),
    };
    onClose();
    navigate("/candidates/brief-review", { state });
  };

  return (
    <Modal
      open={open}
      title="Improve the brief"
      description="Pick the feedback that should shape the brief. Candidates who withdrew are left out — they say nothing about the role."
      onClose={onClose}
      contentClassName="jd-improve-modal"
      footer={
        <ModalFooter split>
          <span className="jd-improve-modal__hint">
            {selectedIds.length} of {notes.length} selected
            {notes.length > MAX_SELECTED ? ` · ${MAX_SELECTED} at a time` : ""}
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={goToReview}
              disabled={selectedIds.length === 0}
            >
              Suggest brief changes
            </Button>
          </div>
        </ModalFooter>
      }
    >
      <div className="jd-improve-modal__notes">
        <div className="jd-improve-modal__notes-actions">
          <button
            type="button"
            className="kanban-filter-btn"
            disabled={selectedIds.length === selectableCount}
            onClick={() => setSelectedIds(notes.slice(0, MAX_SELECTED).map((n) => n.id))}
          >
            {notes.length > MAX_SELECTED ? `Select first ${MAX_SELECTED}` : "Select all"}
          </button>
          <button
            type="button"
            className="kanban-filter-btn"
            disabled={selectedIds.length === 0}
            onClick={() => setSelectedIds([])}
          >
            Clear
          </button>
        </div>
        {notes.map((n) => {
          const on = selectedIds.includes(n.id);
          return (
            <label
              key={n.id}
              className={cn(
                "jd-improve-modal__note",
                on && "jd-improve-modal__note--on",
                !on && atCap && "jd-improve-modal__note--locked",
              )}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={!on && atCap}
                onChange={() =>
                  setSelectedIds((prev) =>
                    prev.includes(n.id)
                      ? prev.filter((id) => id !== n.id)
                      : [...prev, n.id],
                  )
                }
              />
              <span className="jd-improve-modal__change-body">
                <span className="jd-improve-modal__change-text">
                  {n.kind === "rejection" ? n.rejectionNote : feedbackLabel(n)}
                </span>
                {n.jobNote ? (
                  <span className="jd-improve-modal__change-note">
                    About the role: {n.jobNote}
                  </span>
                ) : null}
                <span className="jd-improve-modal__change-meta">
                  {feedbackLabel(n)}
                  {n.createdAt
                    ? ` · ${new Date(n.createdAt).toLocaleDateString()}`
                    : ""}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
