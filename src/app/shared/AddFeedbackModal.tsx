import { Mic, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { apiJson } from "../api/client";
import { Button } from "../ui/Button";
import { cn } from "../ui/cn";
import { Input } from "../ui/Input";
import { feedbackLabel } from "./JdImproveModal";
import { Modal, ModalFooter } from "../ui/Modal";
import { Textarea } from "../ui/Textarea";

type FeedbackKind = "transcript" | "note";

/** What the server stores. Rejections land in the same list, logged elsewhere. */
type FeedbackEntry = {
  id: number;
  kind: string;
  title: string;
  job_note: string | null;
};

type Props = {
  open: boolean;
  jobId: string;
  userId: string;
  onClose: () => void;
  onSaved: (entry: FeedbackEntry) => void;
};

// Read in the browser, so there is no upload endpoint and nothing is stored
// twice. Anything else has to be pasted.
const TEXT_FILE_EXTS = ["txt", "vtt", "md", "srt"];

// Both built off the one list, so the dialog's filter and the check in readFile
// cannot drift. accept= wants them comma-separated; prose reads better spaced.
const TEXT_FILE_ACCEPT = TEXT_FILE_EXTS.map((e) => `.${e}`).join(",");
const TEXT_FILE_LIST = TEXT_FILE_ACCEPT.replaceAll(",", ", ");

// How much of the file the binary check reads. Binary formats carry NUL bytes
// in their header, so the head settles it — and reading only the head keeps a
// video renamed to .txt out of memory.
const SNIFF_BYTES = 4096;

// Mirrors FEEDBACK_BODY_MAX on the server, which rejects anything longer.
const BODY_MAX = 120_000;

/** Today, in the YYYY-MM-DD an <input type="date"> speaks. Built from the local
 *  parts rather than toISOString(), which hands back yesterday west of UTC. */
function todayIso(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const TABS: {
  kind: FeedbackKind;
  label: string;
  hint: string;
  Icon: typeof Mic;
}[] = [
  {
    kind: "transcript",
    label: "Meeting transcript",
    hint: "Paste it, or pick a .txt or .vtt file",
    Icon: Mic,
  },
  {
    kind: "note",
    label: "Note or email",
    hint: "Paste what the client wrote",
    Icon: MessageSquare,
  },
];

export function AddFeedbackModal({ open, jobId, userId, onClose, onSaved }: Props) {
  const [kind, setKind] = useState<FeedbackKind>("transcript");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [author, setAuthor] = useState("");
  // Most feedback is logged the day it arrives, so today is the answer more
  // often than not — and the field is required, so an empty one only ever
  // stands between the recruiter and Save.
  const [occurredOn, setOccurredOn] = useState(todayIso);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Held apart from `error`: what is wrong with the file belongs under the
  // picker, not at the top of the dialog where the save failure goes.
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Start clean each time it opens; a half-typed transcript from last time
  // would otherwise be saved against whichever job is selected now.
  useEffect(() => {
    if (open) return;
    setKind("transcript");
    setTitle("");
    setBody("");
    setAuthor("");
    setOccurredOn(todayIso());
    setFileName(null);
    setError(null);
    setFileError(null);
  }, [open]);

  const readFile = async (file: File) => {
    setFileError(null);
    // accept= only filters what the dialog offers, and every dialog lets you
    // switch it back to "All files", so the extension is checked again here —
    // before anything is read, so an image or a video is turned away whole.
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    if (!TEXT_FILE_EXTS.includes(ext)) {
      setFileError(
        `File type not supported. Pick a plain text transcript: ${TEXT_FILE_LIST}.`,
      );
      return;
    }
    try {
      // A renamed image or video clears the check above and then decodes to
      // mojibake. Plain text holds no NUL bytes, so the head settles it before
      // the whole file is read.
      if ((await file.slice(0, SNIFF_BYTES).text()).includes("\u0000")) {
        setFileError("File type not supported. That file is not plain text.");
        return;
      }
      const text = await file.text();
      if (!text.trim()) {
        setFileError("That file is empty.");
        return;
      }
      setBody(text.slice(0, BODY_MAX));
      setFileName(file.name);
      // The meeting name is a better default than nothing, and the recruiter
      // can still change it.
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
    } catch {
      setFileError("Could not read that file. Paste the text instead.");
    }
  };

  // What was said and when it was said. A title and a name make the entry
  // easier to find later, but neither changes what the brief is drafted from,
  // so neither is worth blocking the save over.
  const canSave = body.trim().length > 0 && occurredOn.length > 0 && !busy;

  const handleSave = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    try {
      const entry = await apiJson<FeedbackEntry>(`/jobs/${jobId}/feedback-entries`, {
        method: "POST",
        body: JSON.stringify({
          kind,
          // The title is the recruiter's to leave blank, but the server
          // requires one and the overview feed prints it. feedbackLabel is
          // what names an untitled entry everywhere else, so it names this one.
          title: feedbackLabel({
            kind,
            title: title.trim() || null,
            candidateName: null,
          }),
          body: body.trim(),
          user_uuid: userId,
          // Empty is stored as NULL by the endpoint, so this needs no guard.
          author: author.trim(),
          occurred_on: occurredOn,
        }),
      });
      onSaved(entry);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this feedback");
    } finally {
      setBusy(false);
    }
  };

  const isTranscript = kind === "transcript";

  return (
    <Modal
      open={open}
      title="Add client feedback"
      description="What the client said about the role. It is read once on save, so it can shape the brief alongside your rejections."
      onClose={() => {
        if (!busy) onClose();
      }}
      contentClassName="add-feedback-modal"
      footer={
        <ModalFooter split>
          <span className="add-feedback-modal__hint">
            Nothing changes the brief on its own — you review every proposed
            change first.
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={!canSave}>
              {busy ? "Reading…" : "Save feedback"}
            </Button>
          </div>
        </ModalFooter>
      }
    >
      {error ? <div className="add-feedback-modal__error">{error}</div> : null}

      <div className="add-feedback-modal__tabs" role="tablist" aria-label="Feedback source">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={kind === t.kind}
            disabled={busy}
            className={cn(
              "add-feedback-modal__tab",
              kind === t.kind && "add-feedback-modal__tab--on",
            )}
            onClick={() => setKind(t.kind)}
          >
            <t.Icon className="add-feedback-modal__tab-icon" aria-hidden />
            <span className="add-feedback-modal__tab-label">{t.label}</span>
            <span className="add-feedback-modal__tab-hint">{t.hint}</span>
          </button>
        ))}
      </div>

      <div className="add-feedback-modal__fields">
        <label className="add-feedback-modal__field">
          <span className="add-feedback-modal__label">
            {isTranscript ? "Meeting" : "Subject"}
            <span className="add-feedback-modal__optional"> (optional)</span>
          </span>
          <Input
            value={title}
            disabled={busy}
            placeholder={
              isTranscript
                ? "e.g. Shortlist check-in with Dana"
                : "e.g. Re: the two profiles"
            }
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="add-feedback-modal__row">
          <label className="add-feedback-modal__field">
            <span className="add-feedback-modal__label">
              {isTranscript ? "Whose words to weight" : "From"}
              <span className="add-feedback-modal__optional"> (optional)</span>
            </span>
            <Input
              value={author}
              disabled={busy}
              placeholder="e.g. Dana Whitfield (VP Eng)"
              onChange={(e) => setAuthor(e.target.value)}
            />
          </label>
          <label className="add-feedback-modal__field">
            <span className="add-feedback-modal__label">
              {isTranscript ? "Meeting date" : "Date"}
            </span>
            <Input
              type="date"
              value={occurredOn}
              disabled={busy}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </label>
        </div>

        <label className="add-feedback-modal__field">
          <span className="add-feedback-modal__label">
            {isTranscript ? "Transcript" : "What they wrote"}
          </span>
          <Textarea
            rows={isTranscript ? 12 : 10}
            value={body}
            disabled={busy}
            placeholder={
              isTranscript
                ? "Paste the transcript, or pick a file below."
                : "Paste the email or your summary of the call."
            }
            onChange={(e) => {
              setBody(e.target.value.slice(0, BODY_MAX));
              setFileName(null);
              // Typed text is what the file would have supplied, so the
              // complaint about that file no longer stands.
              setFileError(null);
            }}
          />
        </label>

        {isTranscript ? (
          <div className="add-feedback-modal__file-block">
            <div className="add-feedback-modal__file">
              <input
                ref={fileRef}
                type="file"
                accept={TEXT_FILE_ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void readFile(f);
                  // Let the same file be picked again after a clear.
                  e.target.value = "";
                }}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                Choose a file
              </Button>
              <span className="add-feedback-modal__file-name">
                {fileName ?? `Plain text transcripts: ${TEXT_FILE_LIST}`}
              </span>
            </div>
            {fileError ? (
              <p className="add-feedback-modal__file-error" role="alert">
                {fileError}
              </p>
            ) : null}
          </div>
        ) : null}

        {body.length > 0 ? (
          <div className="add-feedback-modal__count">
            {body.length.toLocaleString()} characters
            {body.length >= BODY_MAX ? " · trimmed to the maximum" : ""}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
