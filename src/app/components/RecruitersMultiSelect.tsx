import { ChevronDown, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../ui/cn";

type RecruitersMultiSelectProps = {
  placeholder?: string;
  loadingLabel?: string;
  emptyLabel?: string;
  value: string[];
  options: Array<{ id: string; label: string }>;
  loading?: boolean;
  error?: string | null;
  onToggle: (id: string) => void;
};

export function RecruitersMultiSelect({
  placeholder = "Select recruiters",
  loadingLabel = "Loading recruiters…",
  emptyLabel = "No recruiters available",
  value,
  options,
  loading = false,
  error = null,
  onToggle,
}: RecruitersMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuRect, setMenuRect] = useState<{
    left: number;
    width: number;
    top: number;
  } | null>(null);

  const selectedOptions = options.filter((o) => value.includes(o.id));

  const syncMenuPosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    setMenuRect({ left: r.left, width: r.width, top: r.bottom + 6 });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuRect(null);
      return;
    }
    syncMenuPosition();
  }, [open, syncMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => syncMenuPosition();
    const onScroll = () => syncMenuPosition();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, syncMenuPosition]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const t = e.target as Node;
      const inTrigger = triggerRef.current?.contains(t);
      const inMenu = menuRef.current?.contains(t);
      if (!inTrigger && !inMenu) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
        {error}
      </div>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={loading}
        className={cn(
          "form-control-trigger form-control-trigger--multiselect",
          open && "form-control-trigger--open",
          loading && "cursor-wait opacity-70",
        )}
      >
        <span className="form-control-trigger__chips">
          {loading ? (
            <span className="form-control-trigger__placeholder">{loadingLabel}</span>
          ) : selectedOptions.length === 0 ? (
            <span className="form-control-trigger__placeholder">{placeholder}</span>
          ) : (
            selectedOptions.map((opt) => (
              <span key={opt.id} className="form-chip-input__tag">
                {opt.label}
                <button
                  type="button"
                  className="form-chip-input__tag-remove"
                  aria-label={`Remove ${opt.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggle(opt.id);
                  }}
                >
                  <X className="h-3 w-3" strokeWidth={2.25} />
                </button>
              </span>
            ))
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 self-center text-[var(--text-muted)] transition",
            open && "rotate-180",
          )}
        />
      </button>
      {open &&
        !loading &&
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
              maxHeight: 192,
            }}
            role="listbox"
          >
            {options.length === 0 ? (
              <div className="jobs-dropdown-menu__status">{emptyLabel}</div>
            ) : (
              <div className="p-1.5">
                {options.map((opt) => {
                  const checked = value.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-sm border border-transparent px-3 py-2.5 transition hover:border-[var(--border)] hover:bg-[var(--bg-3)]",
                        checked &&
                          "border-[rgba(var(--accent-rgb),0.35)] bg-[linear-gradient(145deg,rgba(var(--accent-rgb),0.14)_0%,rgba(var(--accent-blue-rgb),0.1)_100%)]",
                      )}
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-[var(--border-strong)] bg-[var(--bg-4)] accent-[var(--accent-primary)]"
                        checked={checked}
                        onChange={() => onToggle(opt.id)}
                      />
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {opt.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
