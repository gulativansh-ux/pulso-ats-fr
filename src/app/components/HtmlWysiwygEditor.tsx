import { useEffect, useRef } from "react";
import { cn } from "../ui/cn";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  editorClassName?: string;
};

export function HtmlWysiwygEditor({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
  editorClassName,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const lastAppliedValueRef = useRef<string>("");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if (lastAppliedValueRef.current === value) return;

    el.innerHTML = value || "";
    lastAppliedValueRef.current = value;
  }, [value]);

  return (
    <div className={cn("rounded-xl border border-slate-200 bg-white p-3", className)}>
      <div
        ref={ref}
        role="textbox"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => {
          const html = (e.currentTarget as HTMLDivElement).innerHTML;
          lastAppliedValueRef.current = html;
          onChange(html);
        }}
        className={cn(
          "min-h-32 overflow-y-auto outline-none text-sm text-slate-700",
          "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_p:first-child]:mt-0 [&_li]:mt-1 [&_h1]:mt-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1:first-child]:mt-0 [&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2:first-child]:mt-0 [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3:first-child]:mt-0",
          editorClassName,
        )}
        data-placeholder={placeholder ?? ""}
      />
      <style>{`
        [contenteditable][data-placeholder]:empty:before {
          content: attr(data-placeholder);
          color: #94a3b8;
        }
      `}</style>
    </div>
  );
}

