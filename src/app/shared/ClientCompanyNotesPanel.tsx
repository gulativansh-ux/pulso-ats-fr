import { Loader2, Paperclip, Plus, StickyNote, Upload, X } from 'lucide-react'
import type { ChangeEvent, CSSProperties } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { CompanyNote } from '../api/clients'
import { Button } from '../ui/Button'
import { cn } from '../ui/cn'
import { Modal, ModalFooter } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'
import { useToast } from '../ui/Toast'
import { DocumentFileActions } from './DocumentFileActions'

const NOTE_FILE_ACCEPT =
  '.pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function logCompanyNotes(step: string, data?: unknown) {
  if (!import.meta.env.DEV) return
  if (data !== undefined) {
    console.log(`[CompanyNotes] ${step}`, data)
  } else {
    console.log(`[CompanyNotes] ${step}`)
  }
}

function describeFiles(fileList: File[] | FileList) {
  return Array.from(fileList).map((file) => ({
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
  }))
}

function formatNoteDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)
}

function formatAuthorType(type: string): string {
  const t = type.trim().toLowerCase()
  if (!t) return '—'
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function ExpandableCellText({
  text,
  className,
  lines = 1,
}: {
  text: string
  className?: string
  lines?: 1 | 2 | 3
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [isTruncated, setIsTruncated] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    function measure() {
      if (!el || expanded) return
      const truncated =
        el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
      setIsTruncated(truncated)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text, expanded, lines])

  const canToggle = isTruncated || expanded

  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        'clients-hub-notes-table__clamp',
        lines > 1 && 'clients-hub-notes-table__clamp--multiline',
        expanded && 'clients-hub-notes-table__clamp--expanded',
        canToggle && 'clients-hub-notes-table__clamp--interactive',
        className,
      )}
      style={
        !expanded && lines > 1
          ? ({ WebkitLineClamp: lines } as CSSProperties)
          : undefined
      }
      onClick={() => {
        if (!canToggle) return
        setExpanded((open) => !open)
      }}
      title={!expanded && canToggle ? text : undefined}
      aria-expanded={expanded}
      disabled={!canToggle}
    >
      {text}
    </button>
  )
}

type ClientCompanyNotesPanelProps = {
  notes: CompanyNote[]
  loading: boolean
  error: string | null
  posting: boolean
  postError: string | null
  onClearPostError?: () => void
  onPost: (body: string, files: File[]) => Promise<boolean>
}

export function ClientCompanyNotesPanel({
  notes,
  loading,
  error,
  posting,
  postError,
  onClearPostError,
  onPost,
}: ClientCompanyNotesPanelProps) {
  const { push: pushToast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    logCompanyNotes('files state updated', {
      count: files.length,
      files: describeFiles(files),
    })
  }, [files])

  useEffect(() => {
    logCompanyNotes('modal open changed', { modalOpen, posting })
  }, [modalOpen, posting])

  function resetForm() {
    logCompanyNotes('resetForm called')
    setBody('')
    setFiles([])
    setLocalError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function closeModal() {
    logCompanyNotes('closeModal called', { posting })
    if (posting) return
    setModalOpen(false)
    resetForm()
  }

  function onFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const picked = input.files
    logCompanyNotes('file input onChange fired', {
      hasFiles: Boolean(picked?.length),
      count: picked?.length ?? 0,
      files: picked ? describeFiles(picked) : [],
      inputValue: input.value,
    })
    if (!picked?.length) {
      logCompanyNotes('file input onChange — no files, exiting early')
      return
    }
    const next = Array.from(picked)
    setFiles((prev) => {
      const merged = [...prev, ...next]
      logCompanyNotes('setFiles merging', {
        previousCount: prev.length,
        addedCount: next.length,
        mergedCount: merged.length,
        merged: describeFiles(merged),
      })
      return merged
    })
    setLocalError(null)
    input.value = ''
    logCompanyNotes('file input cleared after selection')
  }

  async function handleSubmit() {
    const trimmed = body.trim()
    logCompanyNotes('handleSubmit clicked', {
      bodyLength: trimmed.length,
      filesCount: files.length,
      files: describeFiles(files),
    })
    if (!trimmed && files.length === 0) {
      logCompanyNotes('handleSubmit blocked — empty note and no files')
      setLocalError('Add note text or at least one attachment.')
      return
    }
    setLocalError(null)
    const ok = await onPost(trimmed, files)
    logCompanyNotes('handleSubmit onPost result', { ok })
    if (ok) {
      setModalOpen(false)
      resetForm()
    }
  }

  return (
    <div className="clients-hub-notes">
      <div className="clients-hub-panel__header">
        <h3 className="clients-hub-panel__title">
          Company notes
          {notes.length > 0 ? (
            <span className="clients-hub-panel__count">{notes.length}</span>
          ) : null}
        </h3>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => {
            logCompanyNotes('Add note button clicked')
            onClearPostError?.()
            setLocalError(null)
            setModalOpen(true)
          }}
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add note
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Loading notes…</p>
      ) : error ? (
        <div className="admin-message admin-message--error">{error}</div>
      ) : notes.length === 0 ? (
        <div className="clients-hub-empty">
          <StickyNote className="h-8 w-8 text-[var(--text-muted)]" aria-hidden />
          <p className="clients-hub-empty__title">No notes yet</p>
          <p className="clients-hub-empty__sub">
            Use Add note to save internal context and attachments for this company.
          </p>
        </div>
      ) : (
        <div className="clients-hub-notes-table-wrap">
          <table className="clients-hub-notes-table">
            <colgroup>
              <col className="clients-hub-notes-table__col-note" />
              <col className="clients-hub-notes-table__col-attachments" />
              <col className="clients-hub-notes-table__col-author" />
              <col className="clients-hub-notes-table__col-date" />
            </colgroup>
            <thead>
              <tr>
                <th>Note</th>
                <th>Attachments</th>
                <th>Created by</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {notes.map((note) => (
                <tr key={note.id}>
                  <td className="clients-hub-notes-table__body">
                    {note.body?.trim() ? (
                      <ExpandableCellText
                        text={note.body}
                        className="clients-hub-notes-table__text"
                        lines={3}
                      />
                    ) : (
                      <span className="clients-hub-notes-table__muted">—</span>
                    )}
                  </td>
                  <td className="clients-hub-notes-table__attachments-cell">
                    {note.attachments?.length ? (
                      <ul className="clients-hub-notes-table__attachments">
                        {note.attachments.map((att, idx) => {
                          const label = att.file_name?.trim() || 'Attachment'
                          return (
                            <li
                              key={`${note.id}-att-${idx}`}
                              className="clients-hub-notes-table__attachment-row"
                            >
                              <div className="clients-hub-notes-table__attachment-main">
                                <Paperclip
                                  className="clients-hub-notes-table__attachment-icon"
                                  aria-hidden
                                />
                                <ExpandableCellText
                                  text={label}
                                  className={cn(
                                    att.display_url?.trim()
                                      ? 'clients-hub-notes-table__link'
                                      : 'clients-hub-notes-table__file-name',
                                  )}
                                />
                              </div>
                              <DocumentFileActions
                                displayUrl={att.display_url}
                                fileName={label}
                                onUnavailable={() =>
                                  pushToast({
                                    title: 'File unavailable',
                                    description: 'No link for this attachment.',
                                    duration: 6000,
                                  })
                                }
                              />
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <span className="clients-hub-notes-table__muted">—</span>
                    )}
                  </td>
                  <td className="clients-hub-notes-table__author-cell">
                    <div className="clients-hub-notes-table__author">
                      <ExpandableCellText
                        text={note.created_by_name?.trim() || '—'}
                        className="clients-hub-notes-table__author-name"
                      />
                    </div>
                    <div className="clients-hub-notes-table__muted">
                      {formatAuthorType(note.created_by_type)}
                    </div>
                  </td>
                  <td className="clients-hub-notes-table__date">
                    {formatNoteDate(note.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Add note"
        description="Add internal notes and optional file attachments for this company."
        onClose={closeModal}
        surface="default"
        contentClassName="max-w-lg"
        footer={
          <ModalFooter>
            <Button type="button" variant="secondary" disabled={posting} onClick={closeModal}>
              Cancel
            </Button>
            <Button type="button" disabled={posting} onClick={() => void handleSubmit()}>
              {posting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <StickyNote className="h-4 w-4" aria-hidden />
              )}
              {posting ? 'Saving…' : 'Save note'}
            </Button>
          </ModalFooter>
        }
      >
        <div className="clients-hub-notes-modal">
          <label className="form-field-label" htmlFor="company-note-body">
            Note
          </label>
          <Textarea
            id="company-note-body"
            value={body}
            onChange={(e) => {
              setBody(e.target.value)
              setLocalError(null)
            }}
            rows={6}
            placeholder="Write a note about this client…"
            className="clients-hub-notes-modal__textarea"
            disabled={posting}
          />

          <div className="clients-hub-notes-modal__files">
            <span className="form-field-label">Attachments</span>
            <label
              className={cn(
                'btn btn-secondary btn-sm clients-hub-notes-modal__file-label',
                posting && 'pointer-events-none opacity-60',
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={NOTE_FILE_ACCEPT}
                className="hidden"
                disabled={posting}
                onClick={() => logCompanyNotes('file input clicked')}
                onChange={onFilesSelected}
              />
              <span className="inline-flex items-center gap-2">
                <Upload className="h-4 w-4" aria-hidden />
                Choose files
              </span>
            </label>
            {files.length > 0 ? (
              <ul className="clients-hub-notes__file-list">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${file.size}-${index}`}
                    className="clients-hub-notes__file-item"
                  >
                    <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      className="clients-hub-notes__file-remove"
                      aria-label={`Remove ${file.name}`}
                      disabled={posting}
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="clients-hub-notes-modal__hint">No files selected.</p>
            )}
          </div>

          {localError ? (
            <div className="admin-message admin-message--error">{localError}</div>
          ) : null}
          {postError ? (
            <div className="admin-message admin-message--error">{postError}</div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}
