import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, Folder, Loader2, XCircle } from "lucide-react";
import { apiJson } from "../api/client";
import {
  clearDriveToken,
  driveHeaders,
  getDriveToken,
  isDriveSignInConfigured,
  isDriveSignInError,
  loadGoogleSignIn,
  signInToDrive,
} from "../api/googleDrive";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal, ModalFooter } from "../ui/Modal";

/** "Notes by Gemini" Doc or Meet recording in the recruiter's Google Drive (fields used here). */
export type DriveInterviewFile = {
  id: string;
  name: string;
};

/** One level of the recruiter's Drive, as GET /drive-interviews/folders/{id} returns it. */
type DriveFolderContents = {
  folders: DriveInterviewFile[];
  transcripts: DriveInterviewFile[];
  videos: DriveInterviewFile[];
};

/** The meeting folder picked to import from. */
type DriveInterviewFolder = {
  id: string;
  name: string;
  transcripts: DriveInterviewFile[];
  videos: DriveInterviewFile[];
};

/** ats-be's id for the top of My Drive; that level also lists "Shared with me". */
const ROOT: DriveInterviewFile = { id: "root", name: "My Drive" };

/** Tall enough for a useful folder list; inner areas scroll instead of the modal growing. */
const BODY_HEIGHT = "h-[min(24rem,60vh)]";

type PartStatus =
  | { state: "pending" }
  | { state: "done" }
  | { state: "error"; message: string; signInExpired: boolean };

type ImportStatus = {
  /** null when the folder had no transcript to import. */
  transcript: DriveInterviewFile | null;
  videos: DriveInterviewFile[];
  /** Keyed by Drive file id. */
  parts: Record<string, PartStatus>;
};

function errorMessage(e: unknown, fallback: string): string {
  return e && typeof e === "object" && "message" in e
    ? String((e as { message: string }).message)
    : fallback;
}

function toStatus(result: PromiseSettledResult<void>, fallback: string): PartStatus {
  return result.status === "fulfilled"
    ? { state: "done" }
    : {
        state: "error",
        message: errorMessage(result.reason, fallback),
        signInExpired: isDriveSignInError(result.reason),
      };
}

/** Pre-select only when there is nothing to decide. */
function onlyId(files: DriveInterviewFile[]): string[] {
  return files.length === 1 ? [files[0].id] : [];
}

function hasImportable(c: DriveFolderContents): boolean {
  return c.transcripts.length > 0 || c.videos.length > 0;
}

function contentsSummary(c: DriveFolderContents): string {
  const t = c.transcripts.length;
  const v = c.videos.length;
  return [
    t ? `${t} transcript${t === 1 ? "" : "s"}` : null,
    v ? `${v} recording${v === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Sign in to the recruiter's own Google Drive, walk its folders down to the
 * interview's meeting folder, then pick one of its transcripts and any of its
 * recordings; all of them are fetched at the same time.
 */
export function DriveImportModal({
  open,
  onClose,
  onImportTranscript,
  onImportVideo,
}: {
  open: boolean;
  onClose: () => void;
  /** Resolves once the transcript is in the transcript box; rejects with the reason. */
  onImportTranscript: (transcript: DriveInterviewFile) => Promise<void>;
  /** Resolves once the recording is in the candidate's videos; rejects with the reason. */
  onImportVideo: (video: DriveInterviewFile) => Promise<void>;
}) {
  const [signedIn, setSignedIn] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  /** Folders from My Drive down to the one shown; never empty. */
  const [path, setPath] = useState<DriveInterviewFile[]>([ROOT]);
  const [contents, setContents] = useState<DriveFolderContents | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [folder, setFolder] = useState<DriveInterviewFolder | null>(null);
  const [transcriptIds, setTranscriptIds] = useState<string[]>([]);
  const [videoIds, setVideoIds] = useState<string[]>([]);
  const [status, setStatus] = useState<ImportStatus | null>(null);
  // Changes whenever the modal closes, so a request still in flight from an
  // earlier opening cannot land in this one.
  const sessionRef = useRef(0);
  // Folders already opened in this opening, so going back up is instant.
  const cacheRef = useRef(new Map<string, DriveFolderContents>());

  const importing =
    status != null && Object.values(status.parts).some((p) => p.state === "pending");
  // The token expired between picking the files and importing them.
  const importNeedsSignIn =
    status != null &&
    Object.values(status.parts).some((p) => p.state === "error" && p.signInExpired);

  const chooseFolder = (target: DriveInterviewFile, c: DriveFolderContents) => {
    setFolder({ id: target.id, name: target.name, transcripts: c.transcripts, videos: c.videos });
    setTranscriptIds(onlyId(c.transcripts));
    setVideoIds(onlyId(c.videos));
  };

  /** Shows the last folder of `nextPath`. A meeting folder (files, no subfolders) opens straight to the picker. */
  const openPath = useCallback(async (nextPath: DriveInterviewFile[]) => {
    const session = sessionRef.current;
    const target = nextPath[nextPath.length - 1];
    setLoadError(null);
    setOpeningId(target.id);
    try {
      let c = cacheRef.current.get(target.id);
      if (!c) {
        c = await apiJson<DriveFolderContents>(
          `/drive-interviews/folders/${encodeURIComponent(target.id)}`,
          { headers: driveHeaders() },
        );
        if (session !== sessionRef.current) return;
        cacheRef.current.set(target.id, c);
      }
      setPath(nextPath);
      setContents(c);
      setQuery("");
      if (c.folders.length === 0 && hasImportable(c)) chooseFolder(target, c);
    } catch (e: unknown) {
      if (session !== sessionRef.current) return;
      if (isDriveSignInError(e)) {
        clearDriveToken();
        setSignedIn(false);
        setSignInError("Your Google sign-in expired. Sign in again to continue.");
      } else {
        setLoadError(errorMessage(e, "Could not open this folder"));
      }
    } finally {
      if (session === sessionRef.current) setOpeningId(null);
    }
  }, []);

  // A clean slate every time the modal opens; straight to My Drive when still signed in.
  useEffect(() => {
    if (!open) return;
    cacheRef.current = new Map();
    setSigningIn(false);
    setSignInError(null);
    setPath([ROOT]);
    setContents(null);
    setLoadError(null);
    setQuery("");
    setOpeningId(null);
    setFolder(null);
    setStatus(null);
    const hasToken = getDriveToken() != null;
    setSignedIn(hasToken);
    if (hasToken) {
      void openPath([ROOT]);
    } else if (isDriveSignInConfigured()) {
      // Loaded now so the sign-in click opens Google's popup without waiting.
      loadGoogleSignIn().catch((e: unknown) =>
        setSignInError(errorMessage(e, "Could not load Google sign-in")),
      );
    }
    return () => {
      sessionRef.current += 1;
    };
  }, [open, openPath]);

  const signIn = async (chooseAccount: boolean) => {
    const session = sessionRef.current;
    setSignInError(null);
    setSigningIn(true);
    try {
      await signInToDrive(chooseAccount);
      if (session !== sessionRef.current) return;
      // Another account sees different folders.
      cacheRef.current = new Map();
      setFolder(null);
      setStatus(null);
      setSignedIn(true);
      await openPath([ROOT]);
    } catch (e: unknown) {
      if (session === sessionRef.current) setSignInError(errorMessage(e, "Google sign-in failed"));
    } finally {
      if (session === sessionRef.current) setSigningIn(false);
    }
  };

  const visibleFolders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (contents?.folders ?? []).filter((f) => !q || f.name.toLowerCase().includes(q));
  }, [contents, query]);

  const backFromPicker = () => {
    setFolder(null);
    // A meeting folder opened straight to the picker; its own list would be empty.
    if (contents && contents.folders.length === 0 && path.length > 1) {
      void openPath(path.slice(0, -1));
    }
  };

  const chosenTranscript = folder?.transcripts.find((f) => f.id === transcriptIds[0]) ?? null;
  const chosenVideos = folder?.videos.filter((f) => videoIds.includes(f.id)) ?? [];
  // Product: pull whatever the folder has. When it has a kind, one of that kind must be chosen.
  const canImport =
    folder != null &&
    (folder.transcripts.length === 0 || chosenTranscript != null) &&
    (folder.videos.length === 0 || chosenVideos.length > 0);

  const runImport = (transcript: DriveInterviewFile | null, videos: DriveInterviewFile[]) => {
    const pending: PartStatus = { state: "pending" };
    const files = transcript ? [transcript, ...videos] : videos;
    setStatus({
      transcript,
      videos,
      parts: Object.fromEntries(files.map((f) => [f.id, pending])),
    });
    // All start together; each row updates as soon as its own import settles.
    const track = (file: DriveInterviewFile, work: Promise<void>, fallback: string) => {
      void Promise.allSettled([work]).then(([result]) => {
        setStatus((prev) =>
          prev && { ...prev, parts: { ...prev.parts, [file.id]: toStatus(result, fallback) } },
        );
      });
    };
    if (transcript) {
      track(transcript, onImportTranscript(transcript), "Failed to fetch the transcript");
    }
    for (const v of videos) {
      track(v, onImportVideo(v), "Failed to import the recording");
    }
  };

  // Every step has a footer, so the modal keeps one height throughout.
  let footer = (
    <ModalFooter>
      <Button size="sm" variant="secondary" onClick={onClose}>
        Cancel
      </Button>
    </ModalFooter>
  );
  if (status && importNeedsSignIn && !importing) {
    footer = (
      <ModalFooter split>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Done
        </Button>
        <Button size="sm" disabled={signingIn} onClick={() => void signIn(false)}>
          {signingIn ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
          Sign in again
        </Button>
      </ModalFooter>
    );
  } else if (status) {
    footer = (
      <ModalFooter>
        <Button size="sm" onClick={onClose} disabled={importing}>
          {importing ? "Importing…" : "Done"}
        </Button>
      </ModalFooter>
    );
  } else if (folder) {
    footer = (
      <ModalFooter split>
        <Button size="sm" variant="secondary" onClick={backFromPicker}>
          Back
        </Button>
        <Button
          size="sm"
          disabled={!canImport}
          onClick={() => runImport(chosenTranscript, chosenVideos)}
        >
          Import
        </Button>
      </ModalFooter>
    );
  }

  const current = path[path.length - 1];
  let description = "Open the interview's meeting folder to bring in its transcript and recordings.";
  if (folder) description = folder.name;
  else if (!signedIn) description = "Sign in with the Google account that holds the interview recordings.";

  return (
    <Modal
      open={open}
      onClose={() => {
        // The copy finishes on the server either way; staying open keeps its outcome visible.
        if (!importing) onClose();
      }}
      title="Import from Google Drive"
      description={description}
      footer={footer}
    >
      {/* Fixed height for every step: searching or switching steps never resizes the modal. */}
      <div className={BODY_HEIGHT}>
        {status ? (
          <div className="h-full space-y-2 overflow-y-auto">
            {status.transcript ? (
              <ImportRow
                label="Transcript"
                file={status.transcript}
                status={status.parts[status.transcript.id]}
              />
            ) : null}
            {status.videos.map((v) => (
              <ImportRow key={v.id} label="Recording" file={v} status={status.parts[v.id]} />
            ))}
            {importing ? (
              <p className="text-xs text-[var(--text-muted)]">
                Long recordings can take a minute to copy.
              </p>
            ) : null}
            {importNeedsSignIn && !importing ? (
              <p className="text-xs text-[var(--text-muted)]">
                Your Google sign-in expired. Sign in again, then pick the folder to import the rest.
              </p>
            ) : null}
            {signInError ? <p className="text-xs text-rose-600">{signInError}</p> : null}
          </div>
        ) : folder ? (
          <div className="flex h-full flex-col gap-4">
            {folder.transcripts.length > 0 ? (
              <FileChoice
                label="Transcript (choose one)"
                name="drive-transcript"
                files={folder.transcripts}
                selected={transcriptIds}
                onChange={setTranscriptIds}
              />
            ) : (
              <p className="text-xs text-[var(--text-muted)]">This folder has no transcript.</p>
            )}
            {folder.videos.length > 0 ? (
              <FileChoice
                label="Recordings (choose one or more)"
                name="drive-recordings"
                files={folder.videos}
                selected={videoIds}
                onChange={setVideoIds}
                multiple
              />
            ) : (
              <p className="text-xs text-[var(--text-muted)]">This folder has no recording.</p>
            )}
          </div>
        ) : !signedIn ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            {isDriveSignInConfigured() ? (
              <Button size="sm" disabled={signingIn} onClick={() => void signIn(false)}>
                {signingIn ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : null}
                Sign in with Google
              </Button>
            ) : (
              <p className="text-xs text-rose-600">Google sign-in is not configured.</p>
            )}
            {signInError ? <p className="text-xs text-rose-600">{signInError}</p> : null}
          </div>
        ) : (
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-center gap-2">
              <nav aria-label="Folder path" className="flex min-w-0 flex-1 items-center gap-0.5 text-xs">
                {path.map((crumb, i) => {
                  const isLast = i === path.length - 1;
                  return (
                    <span key={`${crumb.id}-${i}`} className="flex min-w-0 items-center gap-0.5">
                      {i > 0 ? (
                        <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                      ) : null}
                      {isLast ? (
                        <span className="truncate font-semibold text-[var(--text-primary)]" title={crumb.name}>
                          {crumb.name}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={openingId != null}
                          onClick={() => void openPath(path.slice(0, i + 1))}
                          className="truncate text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline disabled:cursor-not-allowed"
                          title={crumb.name}
                        >
                          {crumb.name}
                        </button>
                      )}
                    </span>
                  );
                })}
              </nav>
              <button
                type="button"
                disabled={signingIn || openingId != null}
                onClick={() => void signIn(true)}
                className="shrink-0 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline disabled:cursor-not-allowed"
              >
                Switch account
              </button>
            </div>
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search folders in ${current.name}`}
              aria-label="Search folders"
            />
            {loadError ? <p className="text-xs text-rose-600">{loadError}</p> : null}
            {signInError ? <p className="text-xs text-rose-600">{signInError}</p> : null}
            {contents && hasImportable(contents) ? (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs text-[var(--text-secondary)]">
                <span className="min-w-0 flex-1 truncate">
                  This folder has {contentsSummary(contents)}.
                </span>
                <Button size="sm" onClick={() => chooseFolder(current, contents)}>
                  Use this folder
                </Button>
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {contents == null ? (
                loadError ? null : (
                  <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading folders…
                  </p>
                )
              ) : visibleFolders.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  {contents.folders.length === 0 ? "No folders here." : "No folders match."}
                </p>
              ) : (
                <ul className="space-y-1">
                  {visibleFolders.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        disabled={openingId != null}
                        onClick={() => void openPath([...path, f])}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-4)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {openingId === f.id ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                        ) : (
                          <Folder className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className="truncate" title={f.name}>
                          {f.name}
                        </span>
                        <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/**
 * Radio buttons (one) or checkboxes (several) over a folder's files. Sized to its
 * files; only when both lists overflow the step do they shrink and scroll.
 */
function FileChoice({
  label,
  name,
  files,
  selected,
  onChange,
  multiple = false,
}: {
  label: string;
  name: string;
  files: DriveInterviewFile[];
  selected: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
}) {
  return (
    // min-w-0: a fieldset otherwise refuses to be narrower than its longest file name.
    <fieldset className="flex min-h-0 min-w-0 flex-col">
      <legend className="mb-1.5 text-xs font-semibold text-[var(--text-primary)]">{label}</legend>
      <div className="min-h-0 space-y-0.5 overflow-y-auto rounded-lg border border-[var(--border)] p-1">
        {files.map((f) => (
          <label
            key={f.id}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-4)]"
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              checked={selected.includes(f.id)}
              onChange={(e) => {
                if (!multiple) onChange([f.id]);
                else if (e.target.checked) onChange([...selected, f.id]);
                else onChange(selected.filter((id) => id !== f.id));
              }}
            />
            <span className="min-w-0 truncate" title={f.name.trim()}>
              {f.name.trim()}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ImportRow({
  label,
  file,
  status,
}: {
  label: string;
  file: DriveInterviewFile;
  status: PartStatus;
}) {
  return (
    <div className="flex items-start gap-2 text-sm">
      {status.state === "pending" ? (
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[var(--text-muted)]" />
      ) : status.state === "done" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
      )}
      <div className="min-w-0">
        <div className="font-medium text-[var(--text-primary)]">{label}</div>
        <div className="truncate text-xs text-[var(--text-muted)]">{file.name.trim()}</div>
        {status.state === "error" ? (
          <div className="text-xs text-rose-600">{status.message}</div>
        ) : null}
      </div>
    </div>
  );
}
