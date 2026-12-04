import { FileText } from 'lucide-react'
import type { CompanyDocument } from '../api/companyDocuments'
import { useToast } from '../ui/Toast'
import { cn } from '../ui/cn'
import { DocumentFileActions } from './DocumentFileActions'

const ACCENTS = ['indigo', 'sky', 'emerald', 'amber'] as const

function formatDocDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d)
}

function tagFromDocument(doc: CompanyDocument): string {
  const ct = doc.content_type.toLowerCase()
  const name = doc.file_name.toLowerCase()
  if (ct.includes('pdf') || name.endsWith('.pdf')) return 'PDF'
  if (
    ct.includes('word') ||
    ct.includes('msword') ||
    name.endsWith('.doc') ||
    name.endsWith('.docx')
  ) {
    return 'Document'
  }
  if (ct.startsWith('image/')) return 'Image'
  if (ct.startsWith('text/') || name.endsWith('.txt')) return 'Text'
  return 'File'
}

function accentClass(accent: (typeof ACCENTS)[number]) {
  switch (accent) {
    case 'indigo':
      return 'clients-hub-doc-card__icon--indigo'
    case 'sky':
      return 'clients-hub-doc-card__icon--sky'
    case 'emerald':
      return 'clients-hub-doc-card__icon--emerald'
    case 'amber':
      return 'clients-hub-doc-card__icon--amber'
  }
}

export function ClientDocumentsList({
  documents,
}: {
  documents: CompanyDocument[]
}) {
  const { push: pushToast } = useToast()

  function onUnavailable() {
    pushToast({
      title: 'File unavailable',
      description: 'No link for this document.',
      duration: 6000,
    })
  }

  if (documents.length === 0) {
    return (
      <div className="clients-hub-empty">
        <FileText className="h-8 w-8 text-[var(--text-muted)]" aria-hidden />
        <p className="clients-hub-empty__title">No documents uploaded</p>
        <p className="clients-hub-empty__sub">
          Contracts, invoices, and other files from this client will appear here.
        </p>
      </div>
    )
  }

  return (
    <div className="clients-hub-documents">
      {documents.map((doc, index) => {
        const accent = ACCENTS[index % ACCENTS.length]
        return (
          <div key={doc.id} className="clients-hub-doc-card">
            <div
              className={cn('clients-hub-doc-card__icon', accentClass(accent))}
            >
              <FileText className="h-4 w-4" aria-hidden />
            </div>
            <div className="clients-hub-doc-card__body">
              <div className="clients-hub-doc-card__title">{doc.file_name}</div>
              <div className="clients-hub-doc-card__meta">
                <span>{formatDocDate(doc.created_at)}</span>
                <span aria-hidden>·</span>
                <span className="clients-hub-doc-card__tag">
                  {tagFromDocument(doc)}
                </span>
              </div>
            </div>
            <DocumentFileActions
              displayUrl={doc.display_url}
              fileName={doc.file_name}
              onUnavailable={onUnavailable}
            />
          </div>
        )
      })}
    </div>
  )
}
