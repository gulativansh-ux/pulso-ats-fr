import { Loader2, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { deleteCandidateFromJob } from '../api/candidates'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'
import { cn } from '../ui/cn'

type DeleteCandidateFromJobButtonProps = {
  candidateId: number | null | undefined
  jobId: number | null | undefined
  candidateName?: string
  onDeleted?: () => void
  className?: string
  iconClassName?: string
  ariaLabel?: string
}

export function DeleteCandidateFromJobButton({
  candidateId,
  jobId,
  candidateName,
  onDeleted,
  className,
  iconClassName,
  ariaLabel,
}: DeleteCandidateFromJobButtonProps) {
  const { user } = useAuth()
  const { push: pushToast } = useToast()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  const resolvedCandidateId =
    typeof candidateId === 'number' && Number.isFinite(candidateId)
      ? candidateId
      : null
  const resolvedJobId =
    typeof jobId === 'number' && Number.isFinite(jobId) ? jobId : null

  const handleConfirm = useCallback(async () => {
    if (!user?.id || resolvedCandidateId == null || resolvedJobId == null) return
    setLoading(true)
    try {
      await deleteCandidateFromJob({
        request_initiated_by_id: user.id,
        job_id: resolvedJobId,
        candidate_id: resolvedCandidateId,
      })
      pushToast({
        title: 'Candidate removed',
        description: 'The candidate was removed from this job.',
      })
      setOpen(false)
      onDeleted?.()
    } catch (e: unknown) {
      const message =
        e && typeof e === 'object' && 'message' in e
          ? String((e as { message: string }).message)
          : 'Failed to remove candidate from job'
      pushToast({
        title: 'Could not remove candidate',
        description: message,
      })
    } finally {
      setLoading(false)
    }
  }, [
    onDeleted,
    pushToast,
    resolvedCandidateId,
    resolvedJobId,
    user?.id,
  ])

  if (user?.role !== 'admin') return null
  if (resolvedCandidateId == null || resolvedJobId == null || !user.id) {
    return null
  }

  const label =
    ariaLabel ??
    `Remove ${candidateName?.trim() || 'candidate'} from job`

  return (
    <>
      <button
        type="button"
        className={cn('candidate-delete-btn', className)}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        }}
      >
        <Trash2 className={cn('candidate-delete-btn__icon', iconClassName)} aria-hidden />
      </button>

      <Modal
        open={open}
        title="Remove candidate from job"
        surface="form"
        description={
          candidateName?.trim()
            ? `Remove "${candidateName.trim()}" from this job? This cannot be undone.`
            : 'Remove this candidate from the job? This cannot be undone.'
        }
        onClose={() => {
          if (loading) return
          setOpen(false)
        }}
        contentClassName="max-w-lg"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-rose-600 hover:bg-rose-700"
              onClick={() => void handleConfirm()}
              disabled={loading}
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  Removing…
                </span>
              ) : (
                'Remove'
              )}
            </Button>
          </>
        }
      />
    </>
  )
}
