import { Download, Eye } from 'lucide-react'
import {
  openCompanyDocumentUrl,
  viewCompanyDocumentUrl,
} from '../api/companyDocuments'
import { cn } from '../ui/cn'

type Props = {
  displayUrl: string | null | undefined
  fileName: string
  className?: string
  onUnavailable?: () => void
}

export function DocumentFileActions({
  displayUrl,
  fileName,
  className,
  onUnavailable,
}: Props) {
  const canOpen = Boolean(displayUrl?.trim())

  function handleView() {
    if (!viewCompanyDocumentUrl(displayUrl)) onUnavailable?.()
  }

  function handleDownload() {
    if (!openCompanyDocumentUrl(displayUrl)) onUnavailable?.()
  }

  return (
    <div className={cn('doc-file-actions', className)}>
      <button
        type="button"
        className={cn(
          'doc-file-actions__btn',
          !canOpen && 'doc-file-actions__btn--disabled',
        )}
        disabled={!canOpen}
        title={canOpen ? 'View' : 'View not available'}
        aria-label={canOpen ? `View ${fileName}` : 'View not available'}
        onClick={handleView}
      >
        <Eye className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(
          'doc-file-actions__btn',
          !canOpen && 'doc-file-actions__btn--disabled',
        )}
        disabled={!canOpen}
        title={canOpen ? 'Download' : 'Download not available'}
        aria-label={canOpen ? `Download ${fileName}` : 'Download not available'}
        onClick={handleDownload}
      >
        <Download className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
