import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Underline,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "./cn";

function ToolbarBtn({
  icon,
  title,
  onClick,
  active = false,
}: {
  icon: React.ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        "form-rich-editor__toolbar-btn",
        active && "form-rich-editor__toolbar-btn--active",
      )}
    >
      {icon}
    </button>
  );
}

function ToolbarDivider() {
  return <div className="form-rich-editor__toolbar-divider" aria-hidden />;
}

function ToolbarGroup({ children }: { children: React.ReactNode }) {
  return <div className="form-rich-editor__toolbar-group">{children}</div>;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  bodyClassName,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  bodyClassName?: string;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const isSyncingRef = useRef(false);
  const [activeState, setActiveState] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    ul: false,
    ol: false,
    pre: false,
  });

  const refreshActiveState = useCallback(() => {
    if (!editorRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (!editorRef.current.contains(sel.anchorNode)) return;

    setActiveState({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      underline: document.queryCommandState("underline"),
      strike: document.queryCommandState("strikeThrough"),
      ul: document.queryCommandState("insertUnorderedList"),
      ol: document.queryCommandState("insertOrderedList"),
      pre: String(document.queryCommandValue("formatBlock") || "")
        .toLowerCase()
        .includes("pre"),
    });
  }, []);

  const exec = useCallback(
    (command: string, commandValue?: string) => {
      editorRef.current?.focus();
      document.execCommand(command, false, commandValue);
      onChange(editorRef.current?.innerHTML ?? "");
      refreshActiveState();
    },
    [onChange, refreshActiveState],
  );

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    if (isSyncingRef.current) {
      isSyncingRef.current = false;
      return;
    }

    const current = editor.innerHTML;
    if (current === value) return;

    if (/<[a-z][\s\S]*>/i.test(value)) {
      editor.innerHTML = value;
    } else {
      editor.textContent = value;
    }
  }, [value]);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshActiveState);
    return () =>
      document.removeEventListener("selectionchange", refreshActiveState);
  }, [refreshActiveState]);

  return (
    <>
      <div className="form-rich-editor__toolbar">
        <ToolbarGroup>
          <ToolbarBtn
            title="Align left"
            onClick={() => exec("justifyLeft")}
            icon={<AlignLeft className="h-3.5 w-3.5" />}
          />
          <ToolbarBtn
            title="Align center"
            onClick={() => exec("justifyCenter")}
            icon={<AlignCenter className="h-3.5 w-3.5" />}
          />
          <ToolbarBtn
            title="Align right"
            onClick={() => exec("justifyRight")}
            icon={<AlignRight className="h-3.5 w-3.5" />}
          />
        </ToolbarGroup>
        <ToolbarDivider />
        <ToolbarGroup>
          <ToolbarBtn
            title="Bold"
            onClick={() => exec("bold")}
            icon={<Bold className="h-3.5 w-3.5" />}
            active={activeState.bold}
          />
          <ToolbarBtn
            title="Italic"
            onClick={() => exec("italic")}
            icon={<Italic className="h-3.5 w-3.5" />}
            active={activeState.italic}
          />
          <ToolbarBtn
            title="Underline"
            onClick={() => exec("underline")}
            icon={<Underline className="h-3.5 w-3.5" />}
            active={activeState.underline}
          />
          <ToolbarBtn
            title="Strikethrough"
            onClick={() => exec("strikeThrough")}
            icon={<Strikethrough className="h-3.5 w-3.5" />}
            active={activeState.strike}
          />
        </ToolbarGroup>
        <ToolbarDivider />
        <ToolbarGroup>
          <ToolbarBtn
            title="Bullet list"
            onClick={() => exec("insertUnorderedList")}
            icon={<List className="h-3.5 w-3.5" />}
            active={activeState.ul}
          />
          <ToolbarBtn
            title="Numbered list"
            onClick={() => exec("insertOrderedList")}
            icon={<ListOrdered className="h-3.5 w-3.5" />}
            active={activeState.ol}
          />
        </ToolbarGroup>
        <ToolbarDivider />
        <ToolbarGroup>
          <ToolbarBtn
            title="Heading 1"
            onClick={() => exec("formatBlock", "h1")}
            icon={<span className="form-rich-editor__heading-label">H1</span>}
          />
          <ToolbarBtn
            title="Heading 2"
            onClick={() => exec("formatBlock", "h2")}
            icon={<span className="form-rich-editor__heading-label">H2</span>}
          />
          <ToolbarBtn
            title="Heading 3"
            onClick={() => exec("formatBlock", "h3")}
            icon={<span className="form-rich-editor__heading-label">H3</span>}
          />
        </ToolbarGroup>
        <ToolbarDivider />
        <ToolbarGroup>
          <ToolbarBtn
            title="Quote"
            onClick={() => exec("formatBlock", "blockquote")}
            icon={<span className="form-rich-editor__heading-label">"</span>}
          />
          <ToolbarBtn
            title="Insert code block"
            onClick={() => exec("formatBlock", "pre")}
            icon={<Code className="h-3.5 w-3.5" />}
            active={activeState.pre}
          />
        </ToolbarGroup>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder ?? ""}
        onInput={(e) => {
          isSyncingRef.current = true;
          onChange((e.currentTarget as HTMLDivElement).innerHTML);
        }}
        className={cn(
          "form-rich-editor__body",
          "[&_a]:text-[var(--accent-primary)] [&_a]:underline",
          "[&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc",
          "[&_h1]:mt-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1:first-child]:mt-0",
          "[&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2:first-child]:mt-0",
          "[&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3:first-child]:mt-0",
          "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-[var(--bg-4)] [&_pre]:p-2",
          bodyClassName,
        )}
      />
    </>
  );
}
