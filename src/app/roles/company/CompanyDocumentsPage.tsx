import {
  FileText,
  Loader2,
  Search,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  listCompanyDocuments,
  resolveCompanyIdForUser,
  uploadCompanyDocuments,
  type CompanyDocument,
} from "../../api/companyDocuments";
import { DocumentFileActions } from "../../shared/DocumentFileActions";
import { useAuth } from "../../auth/AuthContext";
import { Button } from "../../ui/Button";
import { Card, CardContent } from "../../ui/Card";
import { Input } from "../../ui/Input";
import { useToast } from "../../ui/Toast";
import { cn } from "../../ui/cn";

type DocAccent = "indigo" | "sky" | "emerald" | "amber";

type DocDisplay = {
  id: number;
  title: string;
  dateLabel: string;
  tag: string;
  accent: DocAccent;
  displayUrl: string | null;
};

const ACCENTS: DocAccent[] = ["indigo", "sky", "emerald", "amber"];

function accentClasses(accent: DocAccent) {
  switch (accent) {
    case "indigo":
      return {
        badge: "bg-indigo-50 text-indigo-700 ring-indigo-100",
        tag: "text-indigo-700",
      };
    case "sky":
      return {
        badge: "bg-sky-50 text-sky-700 ring-sky-100",
        tag: "text-sky-700",
      };
    case "emerald":
      return {
        badge: "bg-emerald-50 text-emerald-700 ring-emerald-100",
        tag: "text-emerald-700",
      };
    case "amber":
      return {
        badge: "bg-amber-50 text-amber-700 ring-amber-100",
        tag: "text-amber-700",
      };
  }
}

function formatDocDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function tagFromDocument(doc: CompanyDocument): string {
  const ct = doc.content_type.toLowerCase();
  const name = doc.file_name.toLowerCase();
  if (ct.includes("pdf") || name.endsWith(".pdf")) return "PDF";
  if (
    ct.includes("word") ||
    ct.includes("msword") ||
    name.endsWith(".doc") ||
    name.endsWith(".docx")
  ) {
    return "Document";
  }
  if (
    ct.includes("sheet") ||
    ct.includes("excel") ||
    name.endsWith(".xls") ||
    name.endsWith(".xlsx")
  ) {
    return "Spreadsheet";
  }
  if (ct.startsWith("image/")) return "Image";
  return "File";
}

function toDisplay(doc: CompanyDocument, index: number): DocDisplay {
  return {
    id: doc.id,
    title: doc.file_name,
    dateLabel: formatDocDate(doc.created_at),
    tag: tagFromDocument(doc),
    accent: ACCENTS[index % ACCENTS.length],
    displayUrl: doc.display_url,
  };
}

function SectionHeader({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        {title}
      </span>
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
        {count}
      </span>
    </div>
  );
}

export function CompanyDocumentsPage() {
  const { user } = useAuth();
  const { push: pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = user?.role === "company";

  const [query, setQuery] = useState("");
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [documents, setDocuments] = useState<CompanyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!user?.id) {
      setDocuments([]);
      setCompanyId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const resolvedId = await resolveCompanyIdForUser(
        user.id,
        user.company_name,
      );
      setCompanyId(resolvedId);
      if (resolvedId == null) {
        setDocuments([]);
        setLoadError("Company not found for this account.");
        return;
      }
      const res = await listCompanyDocuments(resolvedId, user.id);
      setDocuments(Array.isArray(res.items) ? res.items : []);
    } catch (err: unknown) {
      setDocuments([]);
      setLoadError(
        (err as { message?: string })?.message ?? "Failed to load documents",
      );
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.company_name]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const displayDocs = useMemo(
    () => documents.map((d, i) => toDisplay(d, i)),
    [documents],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return displayDocs;
    return displayDocs.filter((d) => {
      const hay = `${d.title} ${d.tag} ${d.dateLabel}`.toLowerCase();
      return hay.includes(q);
    });
  }, [displayDocs, query]);

  async function onFilesSelected(fileList: FileList | null) {
    if (!fileList?.length || !canUpload || companyId == null) return;
    const files = Array.from(fileList);
    setUploading(true);
    try {
      await uploadCompanyDocuments(companyId, files);
      pushToast({
        title: "Document uploaded",
        description:
          files.length === 1
            ? files[0].name
            : `${files.length} files uploaded`,
      });
      await loadDocuments();
    } catch (err: unknown) {
      pushToast({
        title: "Upload failed",
        description:
          (err as { message?: string })?.message ?? "Could not upload document",
        duration: 10_000,
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold text-slate-900">Documents</div>
          <div className="text-sm text-slate-500">
            {loading
              ? "Loading documents…"
              : `${filtered.length} document${filtered.length === 1 ? "" : "s"} available`}
          </div>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {canUpload ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="sr-only"
                aria-hidden
                onChange={(e) => void onFilesSelected(e.target.files)}
              />
              <Button
                type="button"
                variant="primary"
                disabled={uploading || loading || companyId == null}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden />
                )}
                {uploading ? "Uploading…" : "Add document"}
              </Button>
            </>
          ) : null}

          <div className="w-full max-w-sm">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search documents…"
                className="pl-9"
              />
            </div>
          </div>
        </div>
      </div>

      <Card className="rounded-3xl border-slate-200/80 shadow-sm">
        <CardContent className="space-y-6 py-6">
          {loadError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {loadError}
            </div>
          ) : null}

          <div className="space-y-3">
            <SectionHeader title="Documents" count={filtered.length} />
            {loading ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-12 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Loading…
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
                {query.trim()
                  ? "No documents match your search."
                  : canUpload
                    ? "No documents yet. Use Add document to upload."
                    : "No documents available."}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filtered.map((d) => (
                  <DocCard key={d.id} doc={d} />
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function DocCard({ doc }: { doc: DocDisplay }) {
  const { push: pushToast } = useToast();
  const a = accentClasses(doc.accent);

  function onUnavailable() {
    pushToast({
      title: "File unavailable",
      description: "No file link for this document.",
      duration: 6000,
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ring-1",
            a.badge,
          )}
        >
          <FileText className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">
            {doc.title}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            <span>{doc.dateLabel}</span>
            <span aria-hidden className="text-slate-300">
              ·
            </span>
            <span className={cn("font-semibold", a.tag)}>{doc.tag}</span>
          </div>
        </div>
      </div>

      <DocumentFileActions
        displayUrl={doc.displayUrl}
        fileName={doc.title}
        className="doc-file-actions--on-light"
        onUnavailable={onUnavailable}
      />
    </div>
  );
}
