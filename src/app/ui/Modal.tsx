import type { ReactNode } from 'react'
import { Children, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from './cn'

export function ModalFooter({
  className,
  children,
  split,
}: {
  className?: string
  children: ReactNode
  split?: boolean
}) {
  return (
    <div
      className={cn(
        'app-modal__footer',
        split && 'app-modal__footer--split',
        className,
      )}
    >
      {children}
    </div>
  )
}

function hasModalBodyContent(children: ReactNode): boolean {
  if (children == null || children === false) return false
  if (Children.count(children) === 0) return false
  return true
}

/**
 * Scroll-lock without clipping the page to half the viewport.
 * - Freeze body with position:fixed at the current scroll offset
 * - Keep body overflow visible + min-height 100vh so content still fills the screen
 * - Modal portals to <html> so it is NOT trapped in body's fixed containing block
 */
function lockBodyScroll() {
  const scrollY = window.scrollY
  const scrollbarWidth =
    window.innerWidth - document.documentElement.clientWidth

  const prev = {
    htmlOverflow: document.documentElement.style.overflow,
    bodyPosition: document.body.style.position,
    bodyTop: document.body.style.top,
    bodyLeft: document.body.style.left,
    bodyRight: document.body.style.right,
    bodyWidth: document.body.style.width,
    bodyMinHeight: document.body.style.minHeight,
    bodyOverflow: document.body.style.overflow,
    bodyPaddingRight: document.body.style.paddingRight,
  }

  document.documentElement.style.overflow = 'hidden'
  document.body.style.position = 'fixed'
  document.body.style.top = `-${scrollY}px`
  document.body.style.left = '0'
  document.body.style.right = '0'
  document.body.style.width = '100%'
  document.body.style.minHeight = '100vh'
  // Important: do not clip body — clipping + fixed is what caused the grey half-screen.
  document.body.style.overflow = 'visible'
  if (scrollbarWidth > 0) {
    document.body.style.paddingRight = `${scrollbarWidth}px`
  }

  return () => {
    document.documentElement.style.overflow = prev.htmlOverflow
    document.body.style.position = prev.bodyPosition
    document.body.style.top = prev.bodyTop
    document.body.style.left = prev.bodyLeft
    document.body.style.right = prev.bodyRight
    document.body.style.width = prev.bodyWidth
    document.body.style.minHeight = prev.bodyMinHeight
    document.body.style.overflow = prev.bodyOverflow
    document.body.style.paddingRight = prev.bodyPaddingRight
    window.scrollTo(0, scrollY)
  }
}

export function Modal({
  open,
  title,
  description,
  children,
  footer,
  footerClassName,
  onClose,
  contentClassName,
  bodyClassName,
  surface = 'form',
}: {
  open: boolean
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  footerClassName?: string
  onClose: () => void
  contentClassName?: string
  bodyClassName?: string
  /** `form` — dark form modal (Add candidates / Create offer style) */
  surface?: 'default' | 'form'
}) {
  const isFormSurface = surface !== 'default'
  const showBody = hasModalBodyContent(children)
  const backdropMouseDownTarget = useRef<EventTarget | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const unlock = lockBodyScroll()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      unlock()
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  // Portal onto <html>, not <body>: body is position:fixed while open, and that
  // would become the containing block for a body-ported fixed overlay (half blank).
  const mountNode =
    typeof document !== 'undefined' ? document.documentElement : null
  if (!mountNode) return null

  return createPortal(
    <div className="app-modal-root" role="presentation">
      <div
        className="app-modal-backdrop"
        onMouseDown={(e) => {
          backdropMouseDownTarget.current = e.target
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            backdropMouseDownTarget.current === e.currentTarget
          ) {
            onClose()
          }
          backdropMouseDownTarget.current = null
        }}
        aria-hidden
      />
      <div className="app-modal-scroll">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className={cn(
            'app-portal pointer-events-auto relative z-[1] w-full max-w-2xl max-h-[min(90vh,900px)] flex flex-col overflow-hidden',
            isFormSurface
              ? 'rounded-3xl border border-[var(--border)] bg-[var(--bg-2)] shadow-2xl'
              : 'rounded-3xl border border-slate-200/80 bg-white shadow-2xl',
            contentClassName,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="app-modal__header">
            <div className="app-modal__header-lead">
              <div id="modal-title" className="app-modal__title">
                {title}
              </div>
              {description ? (
                <div className="app-modal__description">{description}</div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              title="Close"
              className="app-modal__close"
            >
              <X className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.25} />
            </button>
          </div>
          {showBody ? (
            <div className={cn('app-modal__body', bodyClassName)}>{children}</div>
          ) : null}
          {footer != null ? (
            <div className={cn('app-modal__footer', footerClassName)}>{footer}</div>
          ) : null}
        </div>
      </div>
    </div>,
    mountNode,
  )
}
