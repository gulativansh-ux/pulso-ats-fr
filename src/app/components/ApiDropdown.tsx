import { ChevronDown } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../ui/cn'

type ApiDropdownProps = {
  placeholder: string
  value: string
  displayLabel?: string
  options: Array<{ id: string; label: string }>
  loading: boolean
  error: string | null
  onOpen: () => void | Promise<void>
  onSelect: (id: string) => void
}

export function ApiDropdown({
  placeholder,
  value,
  displayLabel,
  options,
  loading,
  error,
  onOpen,
  onSelect,
}: ApiDropdownProps) {
  const [open, setOpen] = useState(false)
  const [hasOpened, setHasOpened] = useState(false)
  const [menuMaxHeight, setMenuMaxHeight] = useState(192)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuRect, setMenuRect] = useState<{
    left: number
    width: number
    top?: number
    bottom?: number
  } | null>(null)

  const resolvedLabel =
    displayLabel ?? options.find((o) => o.id === value)?.label ?? undefined
  const showPlaceholder = !resolvedLabel && (!value || value === '0')

  const handleOpen = useCallback(async () => {
    if (!hasOpened) {
      setHasOpened(true)
      await onOpen()
    }
    setOpen((o) => !o)
  }, [hasOpened, onOpen])

  const syncMenuPosition = useCallback(() => {
    const btn = triggerRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const gap = 6
    const desired = 192
    const below = Math.max(0, window.innerHeight - rect.bottom - gap)
    const above = Math.max(0, rect.top - gap)
    const placement =
      below < desired && above > below ? ('up' as const) : ('down' as const)
    const available = placement === 'down' ? below : above
    setMenuMaxHeight(Math.max(120, Math.min(desired, Math.floor(available))))
    setMenuRect({
      left: rect.left,
      width: rect.width,
      top: placement === 'down' ? rect.bottom + gap : undefined,
      bottom:
        placement === 'up' ? window.innerHeight - rect.top + gap : undefined,
    })
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      setMenuRect(null)
      return
    }
    syncMenuPosition()
  }, [open, options.length, loading, error, syncMenuPosition])

  useEffect(() => {
    if (!open) return
    const onResize = () => syncMenuPosition()
    const onScroll = () => syncMenuPosition()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, syncMenuPosition])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const t = e.target as Node
      const inTrigger = triggerRef.current?.contains(t)
      const inMenu = menuRef.current?.contains(t)
      if (!inTrigger && !inMenu) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => void handleOpen()}
        className={cn(
          'form-control-trigger',
          open && 'form-control-trigger--open',
        )}
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-left',
            showPlaceholder && 'form-control-trigger__placeholder',
          )}
        >
          {loading ? 'Loading…' : (resolvedLabel ?? placeholder)}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-[var(--text-muted)] transition',
            open && 'rotate-180',
          )}
        />
      </button>
      {open &&
        menuRect &&
        createPortal(
          <div
            ref={menuRef}
            className="jobs-dropdown-menu app-portal fixed overflow-y-auto"
            style={{
              zIndex: 20000,
              left: menuRect.left,
              width: menuRect.width,
              top: menuRect.top,
              bottom: menuRect.bottom,
              maxHeight: menuMaxHeight,
            }}
            role="listbox"
          >
            {loading ? (
              <div className="jobs-dropdown-menu__status">Loading…</div>
            ) : error ? (
              <div className="jobs-dropdown-menu__status jobs-dropdown-menu__status--error">
                {error}
              </div>
            ) : options.length === 0 ? (
              <div className="jobs-dropdown-menu__status">No options</div>
            ) : (
              <div className="p-1.5">
                {options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={value === opt.id}
                    onClick={() => {
                      onSelect(opt.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'jobs-dropdown-menu__item',
                      value === opt.id && 'jobs-dropdown-menu__item--selected',
                    )}
                  >
                    <span className="jobs-dropdown-menu__item-title">{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
