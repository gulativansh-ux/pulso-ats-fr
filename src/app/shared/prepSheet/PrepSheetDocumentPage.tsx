import { ArrowLeft, Download, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { downloadPrepSheetDocx } from '../../api/prepSheetDocx'
import { usePageHeaderTitleLeading } from '../../layout/PageHeaderToolbar'
import {
  getPrepSheetForCandidate,
  prepSheetDocumentTitle,
  type PrepSheetResponse,
} from '../../api/prepSheets'
import { Button } from '../../ui/Button'
import { buildCandidateDetailsPath } from '../candidateDetailApi'
import { PrepSheetDocumentView } from './PrepSheetDocumentView'

function parseRouteId(raw: string | undefined): number | null {
  if (!raw?.trim()) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function PrepSheetDocumentPage() {
  const { candidateId: candidateIdParam, sheetId: sheetIdParam } = useParams<{
    candidateId: string
    sheetId: string
  }>()
  const candidateId = parseRouteId(candidateIdParam)
  const sheetId = parseRouteId(sheetIdParam)
  const navigate = useNavigate()
  const location = useLocation()
  const [sheet, setSheet] = useState<PrepSheetResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadSheet = useCallback(async () => {
    if (candidateId == null || sheetId == null) {
      setSheet(null)
      setError('Invalid prep sheet link.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const found = await getPrepSheetForCandidate(candidateId, sheetId)
      if (!found) {
        setSheet(null)
        setError('Prep sheet not found.')
        return
      }
      setSheet(found)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load prep sheet'
      setError(msg)
      setSheet(null)
    } finally {
      setLoading(false)
    }
  }, [candidateId, sheetId])

  useEffect(() => {
    void loadSheet()
  }, [loadSheet])

  // Sheets are opened from the candidate page, so going back in history returns
  // there. A sheet opened straight from a link has no in-app history, so open the
  // candidate page for the sheet's job instead, replacing this entry so the
  // browser's Back button does not loop between the two pages.
  const canGoBack = location.key !== 'default'
  const fallbackJobId = sheet?.job_id ? String(sheet.job_id) : undefined
  const handleBack = useCallback(() => {
    if (canGoBack) {
      navigate(-1)
      return
    }
    if (candidateId == null) return
    navigate(buildCandidateDetailsPath(candidateId, { jobId: fallbackJobId }), {
      replace: true,
    })
  }, [canGoBack, candidateId, fallbackJobId, navigate])

  const backButton = useMemo(
    () => (
      <button
        type="button"
        className="candidate-details-back-btn"
        onClick={handleBack}
        // Without history, wait for the sheet so the fallback keeps its job.
        disabled={!canGoBack && (candidateId == null || loading)}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        <span>Back to candidate</span>
      </button>
    ),
    [canGoBack, candidateId, handleBack, loading],
  )
  // Same placement as the candidate page's back button: left of the page title.
  usePageHeaderTitleLeading(backButton)

  async function handleDownload() {
    if (!sheet || downloading) return
    setDownloading(true)
    try {
      await downloadPrepSheetDocx(sheet)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="prep-sheet-doc-page">
      <div className="prep-sheet-doc-page__toolbar">
        <div className="prep-sheet-doc-page__toolbar-text">
          <div className="prep-sheet-doc-page__toolbar-title">
            {sheet ? prepSheetDocumentTitle(sheet) : 'Interview prep sheet'}
          </div>
          {sheet ? (
            <div className="prep-sheet-doc-page__toolbar-sub">
              Candidate #{sheet.candidate_id} · Sheet #{sheet.id}
            </div>
          ) : null}
        </div>
        <div className="prep-sheet-doc-page__toolbar-actions">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleDownload()}
            disabled={!sheet || downloading}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Download className="h-4 w-4" aria-hidden />
            )}
            {downloading ? 'Downloading…' : 'Download'}
          </Button>
        </div>
      </div>

      <div className="prep-sheet-doc-page__body">
        {loading ? (
          <div className="prep-sheet-doc-page__state">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            Loading prep sheet…
          </div>
        ) : error ? (
          <div className="prep-sheet-doc-page__state prep-sheet-doc-page__state--error">
            {error}
          </div>
        ) : sheet ? (
          <PrepSheetDocumentView sheet={sheet} />
        ) : null}
      </div>
    </div>
  )
}
