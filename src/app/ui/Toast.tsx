import { Bell, X } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

export type ToastAction = {
  label: string
  onClick: () => void
}

export type ToastItem = {
  id: string
  title: string
  description?: string
  action?: ToastAction
  /** ms; 0 = stay until dismissed manually or via dismiss() */
  duration?: number
}

type ToastContextValue = {
  push: (toast: Omit<ToastItem, 'id'> & { id?: string }) => string
  dismiss: (id: string) => void
  hasToasts: boolean
}

const ToastContext = createContext<ToastContextValue | null>(null)

/** Works on HTTP / LAN dev URLs where `crypto.randomUUID` may be unavailable. */
function createToastId(): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  if (uuid) return uuid
  return `toast-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    (toast: Omit<ToastItem, 'id'> & { id?: string }) => {
      const id = toast.id ?? createToastId()
      const duration = toast.duration ?? 8000

      setToasts((prev) => {
        const without = prev.filter((t) => t.id !== id)
        return [...without, { ...toast, id }]
      })

      const existing = timersRef.current.get(id)
      if (existing) clearTimeout(existing)

      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration)
        timersRef.current.set(id, timer)
      }

      return id
    },
    [dismiss],
  )

  const hasToasts = toasts.length > 0

  useEffect(() => {
    document.body.classList.toggle('has-toast', hasToasts)
    return () => document.body.classList.remove('has-toast')
  }, [hasToasts])

  const value = useMemo(
    () => ({ push, dismiss, hasToasts }),
    [push, dismiss, hasToasts],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}

function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}) {
  if (toasts.length === 0) return null

  return (
    <div className="toast-viewport" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => (
        <div key={toast.id} role="status" className="toast-item">
          <div className="flex gap-3 p-3 pr-10">
            <div className="toast-item__icon">
              <Bell className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="toast-item__title">{toast.title}</div>
              {toast.description ? (
                <p className="toast-item__description">{toast.description}</p>
              ) : null}
              {toast.action ? (
                <button
                  type="button"
                  className="toast-item__action"
                  onClick={toast.action.onClick}
                >
                  {toast.action.label}
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className="toast-item__close"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
