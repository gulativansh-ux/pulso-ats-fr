import { Bell, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiJson, type ApiError } from "../api/client";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { RichTextEditor } from "../ui/RichTextEditor";
import { cn } from "../ui/cn";
function formatScheduledAtTime(localValue: string): string {
  const raw = localValue.trim();
  if (!raw) return "";
  const [datePart, timePart = ""] = raw.split("T");
  const hhmm = timePart.slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !/^\d{2}:\d{2}$/.test(hhmm)) {
    return "";
  }
  return `${datePart} ${hhmm}`;
}

function buildDefaultSubject(jobTitle: string): string {
  const label = jobTitle.trim() || "this job";
  return `Recall: First Interview needs candidates — ${label}`;
}

function buildDefaultEmailBody(jobTitle: string): string {
  const label = jobTitle.trim() || "this job";
  return `<p>Reminder: we still need more candidates in <strong>First Interview</strong> for <strong>${label}</strong>.</p>`;
}

function hasRichTextContent(html: string): boolean {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0;
}
type StageRecallReminderModalProps = {
  open: boolean;
  onClose: () => void;
  jobId: string;
  jobTitle: string;
  stageName: string;
  stageCandidateCount: number;
  userId?: string;
  userEmail?: string;
  onScheduled?: () => void;
};

export function StageRecallReminderModal({
  open,
  onClose,
  jobId,
  jobTitle,
  stageName,
  stageCandidateCount,
  userId,
  userEmail,
  onScheduled,
}: StageRecallReminderModalProps) {
  const [minCandidate, setMinCandidate] = useState("3");
  const [emailTo, setEmailTo] = useState("");
  const [subject, setSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMinCandidate("3");
    setEmailTo(userEmail?.trim() ?? "");
    setSubject(buildDefaultSubject(jobTitle));
    setEmailBody(buildDefaultEmailBody(jobTitle));
    setScheduledAt("");
    setError(null);
  }, [open, jobTitle, userEmail]);

  const handleSubmit = useCallback(async () => {
    setError(null);
    const parsedJobId = Number(jobId);
    if (!Number.isFinite(parsedJobId) || parsedJobId <= 0) {
      setError("Select a job before scheduling a reminder.");
      return;
    }
    if (!userId?.trim()) {
      setError("You must be signed in to schedule a reminder.");
      return;
    }
    const min = Number(minCandidate);
    if (!Number.isFinite(min) || min < 1) {
      setError("Minimum candidates must be at least 1.");
      return;
    }
    const recipient = emailTo.trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      setError("Enter a valid reminder email address.");
      return;
    }
    const nextSubject = subject.trim();
    if (!nextSubject) {
      setError("Email subject is required.");
      return;
    }
    const nextBody = emailBody.trim();
    if (!hasRichTextContent(nextBody)) {
      setError("Email message is required.");
      return;
    }
    const scheduledAtTime = formatScheduledAtTime(scheduledAt);
    if (!scheduledAtTime) {
      setError("Enter a valid scheduled time (YYYY-MM-DD HH:mm).");
      return;
    }

    setSubmitting(true);
    try {
      await apiJson<unknown>("/scheduler/stage-recall", {
        method: "POST",
        body: JSON.stringify({
          user_id: userId,
          job_id: parsedJobId,
          stage_name: stageName,
          min_candidate: min,
          email_to_be_sent: recipient,
          email_to_be_sent_payload: {
            subject: nextSubject,
            email_body: nextBody,
          },
          scheduled_at_time: scheduledAtTime,
        }),
      });
      onScheduled?.();
      onClose();
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as ApiError).message)
          : "Failed to schedule reminder";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    emailBody,
    emailTo,
    jobId,
    minCandidate,
    onClose,
    onScheduled,
    scheduledAt,
    stageName,
    subject,
    userId,
  ]);

  return (
    <Modal
      open={open}
      title="Schedule stage reminder"
      description={`Send a recall email if ${stageName} has fewer than your minimum. Currently ${stageCandidateCount} candidate${stageCandidateCount === 1 ? "" : "s"} in this stage.`}
      onClose={() => {
        if (submitting) return;
        onClose();
      }}
      contentClassName="max-w-xl"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSubmit()} disabled={submitting}>
            {submitting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Scheduling…
              </span>
            ) : (
              "Schedule reminder"
            )}
          </Button>
        </>
      }
    >
      <div className="stage-recall-modal space-y-4">
        {error ? (
          <div className="stage-recall-modal__error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="stage-recall-modal__banner">
          <Bell className="h-4 w-4 shrink-0" aria-hidden />
          <p>
            At the scheduled time, a reminder is sent if candidates in{" "}
            <strong>{stageName}</strong> (or later stages) are below your
            minimum.
          </p>
        </div>

        <div className="stage-recall-modal__grid">
          <div>
            <label htmlFor="stage-recall-min" className="form-field-label">
              Minimum candidates
            </label>
            <Input
              id="stage-recall-min"
              type="number"
              min={1}
              step={1}
              value={minCandidate}
              onChange={(e) => setMinCandidate(e.target.value)}
              disabled={submitting}
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="stage-recall-email" className="form-field-label">
              Send reminder to
            </label>
            <Input
              id="stage-recall-email"
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              disabled={submitting}
              placeholder="ops@acme.com"
              className="mt-1.5"
            />
          </div>
        </div>

        <div>
          <label htmlFor="stage-recall-scheduled" className="form-field-label">
            Scheduled time
          </label>
          <Input
            id="stage-recall-scheduled"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            disabled={submitting}
            step={60}
            className="mt-1.5"
          />
          <p className="stage-recall-modal__hint">
            America/Chicago local time · format YYYY-MM-DD HH:mm
          </p>
        </div>

        <div>
          <label htmlFor="stage-recall-subject" className="form-field-label">
            Email subject
          </label>
          <Input
            id="stage-recall-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={submitting}
            className="mt-1.5"
          />
        </div>

        <div>
          <label className="form-field-label" id="stage-recall-body-label">
            Email message
          </label>
          <div
            className={cn(
              "form-rich-editor stage-recall-modal__editor mt-1.5 overflow-hidden",
              submitting && "pointer-events-none opacity-60",
            )}
            aria-labelledby="stage-recall-body-label"
          >
            <RichTextEditor
              value={emailBody}
              onChange={setEmailBody}
              placeholder="Write the reminder email message…"
            />
          </div>
        </div>      </div>
    </Modal>
  );
}
