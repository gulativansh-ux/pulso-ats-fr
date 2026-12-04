import { FileText, Loader2, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  listAdminCandidates,
  type AdminCandidateFacet,
  type AdminCandidateFacets,
  type AdminCandidateSearchItem,
} from "../api/adminCandidateSearch";
import { type ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { isCompanyScopedRole, type UserRole } from "../auth/types";
import { usePageHeaderActionsToolbar } from "../layout/PageHeaderToolbar";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { AddCandidatesPage } from "./AddCandidatesPage";
import { isReopenAddCandidateLocationState } from "./addCandidateSave";
import {
  buildCandidateDetailsPath,
  formatCandidateSourceLabel,
  normalizeRatingColor,
  type CandidateDetailsReturnTo,
  type RatingColorVariant,
} from "./candidateDetailApi";
import { cn } from "../ui/cn";
import {
  formatJobRecruitersDisplay,
  type JobRecruitersFields,
} from "./jobRecruiters";
import {
  formatPipelineStageLabel,
  normalizePipelineStageId,
  PIPELINE_STAGE_IDS,
} from "./pipelineStage";
import { CandidateAvatarImg } from "./CandidateAvatarImg";
import { pickCandidateProfileImageUrl } from "./candidateProfileImage";
import { RatingStarsDisplay } from "./RatingStarsDisplay";

type CandidateList = {
  total: number;
  candidates: AdminCandidateSearchItem[];
  facets: AdminCandidateFacets;
};

const ALL_FILTER = "All";
const REJECTED_FILTER = "Rejected";
const ALL_CANDIDATES_STATUS_QUERY = "status";
const SEARCH_QUERY = "q";
const COMPANY_QUERY = "company";
const JOB_QUERY = "job";
const PAGE_QUERY = "page";
const DEFAULT_PAGE = 0;
const PAGE_SIZE = 20;

function readAllCandidatesStatusFromQuery(
  value: string | null | undefined,
): string {
  if (!value?.trim()) return ALL_FILTER;
  try {
    return decodeURIComponent(value.trim());
  } catch {
    return value.trim();
  }
}

function readNonNegativeIntFromQuery(
  value: string | null | undefined,
  fallback: number,
): number {
  if (!value?.trim()) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function buildPaginationItems(
  currentPage: number,
  totalPages: number,
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const pages = new Set<number>([
    0,
    1,
    Math.max(0, currentPage - 1),
    currentPage,
    Math.min(totalPages - 1, currentPage + 1),
    totalPages - 2,
    totalPages - 1,
  ]);
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const items: Array<number | "ellipsis"> = [];
  for (let i = 0; i < sorted.length; i++) {
    const page = sorted[i];
    const prev = sorted[i - 1];
    if (i > 0 && page - prev > 1) items.push("ellipsis");
    items.push(page);
  }
  return items;
}

function formatIsoDate(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { year: "numeric", month: "short", day: "2-digit" });
}

/** Turn `inbox`, `first_interview`, `Hired` into a readable label. */
function formatCandidateStatusLabel(raw: string | null | undefined): string {
  if (!raw?.trim()) return "—";
  return formatPipelineStageLabel(raw);
}

function candidateStatusPillModifier(raw: string | null | undefined): string {
  const k = normalizePipelineStageId(raw);
  if (k === "hired") return "candidate-row-status-pill--hired";
  if (k === "offered") return "candidate-row-status-pill--offer";
  if (k === "reviewing") return "candidate-row-status-pill--reviewing";
  if (k === "client_review") return "candidate-row-status-pill--client-review";
  if (k === "client_interview")
    return "candidate-row-status-pill--client-interview";
  if (k === "first") return "candidate-row-status-pill--first";
  if (k === "inbox") return "candidate-row-status-pill--inbox";
  return "candidate-row-status-pill--default";
}

/** Parse strings like `4.5/5`, `4 / 5`, or a lone `3.5` (out of 5). */
function parseRatingFraction(raw: string | null | undefined): { value: number; max: number } | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+)\s*$/);
  if (m) {
    const value = parseFloat(m[1]);
    const max = parseInt(m[2], 10);
    if (Number.isFinite(value) && Number.isFinite(max) && max > 0) {
      return { value, max };
    }
  }
  if (!s.includes("/")) {
    const value = parseFloat(s);
    if (Number.isFinite(value) && value >= 0 && value <= 5) {
      return { value, max: 5 };
    }
    return null;
  }
  return null;
}

function RatingStarsCell({
  rating,
  ratingColor,
}: {
  rating: string | null | undefined;
  ratingColor?: RatingColorVariant;
}) {
  const parsed = parseRatingFraction(rating);
  if (!parsed) {
    return <span className="text-xs font-medium text-[var(--text-muted)]">—</span>;
  }
  const { value, max } = parsed;
  if (!(max > 0) || !Number.isFinite(value)) {
    return <span className="text-xs font-medium text-[var(--text-muted)]">—</span>;
  }

  const label = `${Math.max(0, Math.min(value, max))}/${max}`;
  const aria = rating?.trim() || label;
  return (
    <div
      className="flex items-center gap-0.5"
      title={rating?.trim() ? `Rating ${rating.trim()}` : label}
      role="img"
      aria-label={`Rating ${aria}`}
    >
      <RatingStarsDisplay
        value={value}
        max={max}
        colorVariant={ratingColor}
        emptyClassName="all-candidates-star-empty"
        solid
      />
    </div>
  );
}

function initialsFromName(name: string | null | undefined): string {
  const parts = (name ?? "").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function CandidateListRow({
  name,
  profileImageUrl,
  linkedinProfileImageUrl,
  linkedinProfileUrls,
  source,
  showSource = true,
  onClick,
}: {
  name: string | null | undefined;
  profileImageUrl?: string | null;
  linkedinProfileUrls?: string | null;
  linkedinProfileImageUrl?: string | null;
  source?: string | null;
  showSource?: boolean;
  onClick: () => void;
}) {
  const displayName = name?.trim() || "Unnamed candidate";
  const imageUrl = useMemo(
    () =>
      pickCandidateProfileImageUrl({
        profile_image_url: profileImageUrl,
        linkedin_profile_image_url: linkedinProfileImageUrl,
        linkedin_profile_urls: linkedinProfileUrls,
      }),
    [linkedinProfileImageUrl, linkedinProfileUrls, profileImageUrl],
  );

  const initials = initialsFromName(name);
  const visibleSource = showSource ? source?.trim() : "";

  return (
    <button
      type="button"
      onClick={onClick}
      title={visibleSource ? `${displayName} · ${visibleSource}` : displayName}
      className="all-candidates-candidate-btn focus:outline-none"
    >
      <span className="all-candidates-candidate-avatar">
        <CandidateAvatarImg
          src={imageUrl}
          className="absolute inset-0 h-full w-full object-cover"
          fallback={
            <span className="all-candidates-candidate-avatar__initials">
              {initials}
            </span>
          }
        />
      </span>
      <div className="min-w-0 flex-1 overflow-hidden">
        <div
          className="truncate text-sm font-semibold leading-snug text-[var(--text-primary)]"
          title={displayName}
        >
          {displayName}
        </div>
        {visibleSource ? (
          <div className="mt-0.5 truncate text-xs font-medium text-[var(--text-muted)]" title={visibleSource}>
            {visibleSource}
          </div>
        ) : (
          <div className="mt-0.5 truncate text-xs font-medium text-[var(--text-muted)]">Open profile</div>
        )}
      </div>
    </button>
  );
}

function RecruiterCell({ job }: { job: JobRecruitersFields }) {
  const [open, setOpen] = useState(false);
  const raw = formatJobRecruitersDisplay(job);
  const recruiters = useMemo(() => {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [raw]);

  if (!raw || raw.trim() === "—" || recruiters.length === 0) {
    return <span className="text-sm font-medium text-[var(--text-muted)]">—</span>;
  }

  const shown = recruiters.slice(0, 2);
  const hiddenCount = Math.max(0, recruiters.length - shown.length);

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm font-medium text-[var(--text-primary)]">
        {open ? recruiters.join(", ") : shown.join(", ")}
      </span>
      {!open && hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="all-candidates-recruiter-more"
          title={recruiters.join(", ")}
          aria-label="Show more recruiters"
        >
          …+{hiddenCount}
        </button>
      ) : null}
    </div>
  );
}

/** Filter options from the facets, keeping the current pick listed when no candidate matches it now. */
function facetSelectOptions(
  facets: AdminCandidateFacet[],
  selected: string,
  labelOf: (facet: AdminCandidateFacet) => string,
): Array<{ value: string; label: string }> {
  const options = facets.map((f) => ({
    value: f.value,
    label: `${labelOf(f)} (${f.count})`,
  }));
  if (selected && !facets.some((f) => f.value === selected)) {
    options.unshift({
      value: selected,
      label: `${labelOf({ value: selected, count: 0 })} (0)`,
    });
  }
  return options;
}

function FacetSelect({
  ariaLabel,
  allLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string;
  allLabel: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="all-candidates-filters__select"
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

export function JobsWithCandidatesPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canAddCandidates =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const showCandidateSourceTag =
    user?.role != null && !isCompanyScopedRole(user.role as UserRole);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CandidateList | null>(null);
  /** Bumped to refetch the current page after a candidate is added. */
  const [reloadKey, setReloadKey] = useState(0);
  /** Only the latest request may update the page; older responses are dropped. */
  const requestIdRef = useRef(0);
  const [addCandidateModalOpen, setAddCandidateModalOpen] = useState(
    () => isReopenAddCandidateLocationState(location.state),
  );
  const [addCandidateRestore, setAddCandidateRestore] = useState(
    () =>
      (isReopenAddCandidateLocationState(location.state)
        ? location.state.addCandidateRestore
        : null),
  );

  /** Search, tab, filters and page all live in the URL, so returning from a profile restores them. */
  const appliedSearch = searchParams.get(SEARCH_QUERY)?.trim() ?? "";
  const company = searchParams.get(COMPANY_QUERY) ?? "";
  const jobId = searchParams.get(JOB_QUERY) ?? "";
  const activeStatus = readAllCandidatesStatusFromQuery(
    searchParams.get(ALL_CANDIDATES_STATUS_QUERY),
  );
  const page = readNonNegativeIntFromQuery(
    searchParams.get(PAGE_QUERY),
    DEFAULT_PAGE,
  );
  const hasFilters = Boolean(appliedSearch || company || jobId);
  /** Draft text in the input — does not hit the API until Enter / Search. */
  const [searchInput, setSearchInput] = useState(appliedSearch);

  // The URL can change without a remount (e.g. the sidebar link clears ?q=): follow it.
  useEffect(() => {
    setSearchInput(appliedSearch);
  }, [appliedSearch]);

  /** Set or clear query params. Any change other than the page itself goes back to the first page. */
  const updateQuery = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!(PAGE_QUERY in changes)) next.delete(PAGE_QUERY);
      if (next.toString() === searchParams.toString()) return;
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const updatePagination = useCallback(
    (nextPage: number) => {
      updateQuery({
        [PAGE_QUERY]: nextPage > DEFAULT_PAGE ? String(nextPage) : null,
      });
    },
    [updateQuery],
  );

  const updateActiveStatus = useCallback(
    (nextStatus: string) => {
      updateQuery({
        [ALL_CANDIDATES_STATUS_QUERY]:
          nextStatus === ALL_FILTER ? null : nextStatus,
      });
    },
    [updateQuery],
  );

  const commitSearch = useCallback(() => {
    updateQuery({ [SEARCH_QUERY]: searchInput.trim() || null });
  }, [searchInput, updateQuery]);

  const clearFilters = useCallback(() => {
    setSearchInput("");
    updateQuery({
      [SEARCH_QUERY]: null,
      [COMPANY_QUERY]: null,
      [JOB_QUERY]: null,
    });
  }, [updateQuery]);

  const openAddCandidateModal = useCallback(() => {
    setAddCandidateModalOpen(true);
  }, []);

  const closeAddCandidateModal = useCallback(() => {
    setAddCandidateModalOpen(false);
    setAddCandidateRestore(null);
  }, []);

  useEffect(() => {
    if (!isReopenAddCandidateLocationState(location.state)) return;
    setAddCandidateRestore(location.state.addCandidateRestore);
    setAddCandidateModalOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    if (!addCandidateModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [addCandidateModalOpen]);

  /** One tab per stage label; a label can stand for several stored spellings. */
  const stageTabs = useMemo(() => {
    // Default stages always get a tab, in pipeline order, even with no candidates.
    const map = new Map<string, { count: number; values: string[] }>(
      PIPELINE_STAGE_IDS.map((id) => [
        formatPipelineStageLabel(id),
        { count: 0, values: [] },
      ]),
    );
    for (const facet of data?.facets.stages ?? []) {
      const label = formatCandidateStatusLabel(facet.value);
      if (label === "—") continue;
      const tab = map.get(label) ?? { count: 0, values: [] };
      tab.count += facet.count;
      tab.values.push(facet.value);
      map.set(label, tab);
    }
    const entries = Array.from(map.entries());
    const defaults = entries.slice(0, PIPELINE_STAGE_IDS.length);
    // Any other stage stored on a candidate follows, most candidates first.
    const others = entries
      .slice(PIPELINE_STAGE_IDS.length)
      .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
    return [...defaults, ...others];
  }, [data?.facets.stages]);

  /**
   * Stage counts ignore the tab and leave rejected candidates out, so with Rejected
   * they add up to every candidate the search and filters match.
   */
  const allCount = useMemo(
    () =>
      (data?.facets.stages ?? []).reduce((sum, f) => sum + f.count, 0) +
      (data?.facets.rejected ?? 0),
    [data?.facets.rejected, data?.facets.stages],
  );

  const isStageTab =
    activeStatus !== ALL_FILTER && activeStatus !== REJECTED_FILTER;
  /**
   * Stored spellings behind the active stage tab, joined into a string so the fetch
   * re-runs only when they change, not whenever a response brings a new facets array.
   * The label and the pipeline id are always added: they are the spellings the status
   * API writes ("First Interview", "inbox"), so the right candidates come back before
   * the first response brings facets, and when a filter change brings in candidates
   * the previous facets did not list.
   */
  const stageKey = useMemo(() => {
    if (!isStageTab) return "";
    const values = new Set(
      stageTabs.find(([label]) => label === activeStatus)?.[1].values ?? [],
    );
    values.add(activeStatus);
    const id = PIPELINE_STAGE_IDS.find(
      (stageId) => formatPipelineStageLabel(stageId) === activeStatus,
    );
    if (id) values.add(id);
    return Array.from(values).sort().join("\n");
  }, [activeStatus, isStageTab, stageTabs]);
  const rejectedOnly = activeStatus === REJECTED_FILTER;

  useEffect(() => {
    if (!user?.id) {
      setData(null);
      return;
    }
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    listAdminCandidates({
      q: appliedSearch,
      stages: stageKey ? stageKey.split("\n") : undefined,
      rejected: rejectedOnly,
      company: company || undefined,
      jobId: jobId || undefined,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setData(res);
      })
      .catch((e: unknown) => {
        if (requestId !== requestIdRef.current) return;
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as ApiError).message)
            : "Failed to load candidates";
        setError(msg);
        setData(null);
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });
  }, [
    appliedSearch,
    company,
    jobId,
    page,
    rejectedOnly,
    reloadKey,
    stageKey,
    user?.id,
  ]);

  const rows = data?.candidates ?? [];
  const listTotal = data?.total ?? 0;
  const pageStart = listTotal === 0 ? 0 : page * PAGE_SIZE + 1;
  const pageEnd =
    listTotal === 0 ? 0 : Math.min(listTotal, page * PAGE_SIZE + rows.length);
  const totalPages = Math.max(1, Math.ceil(listTotal / PAGE_SIZE));
  const hasPreviousPage = page > 0;
  const hasNextPage = page + 1 < totalPages;
  const paginationItems = buildPaginationItems(page, totalPages);

  const companyOptions = useMemo(
    () => facetSelectOptions(data?.facets.companies ?? [], company, (f) => f.value),
    [company, data?.facets.companies],
  );
  const jobOptions = useMemo(
    () =>
      facetSelectOptions(
        data?.facets.jobs ?? [],
        jobId,
        (f) => `${f.label?.trim() || "Untitled job"} · ID ${f.value}`,
      ),
    [data?.facets.jobs, jobId],
  );

  const pageHeaderActionsToolbar = useMemo(
    () => (
      <div className="page-header-jobs-tools">
        <form
          className="page-header-jobs-search"
          onSubmit={(e) => {
            e.preventDefault();
            commitSearch();
          }}
        >
          <Input
            type="text"
            placeholder="Search name, email or LinkedIn…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search candidates"
          />
          <button
            type="submit"
            className="page-header-jobs-search__icon-btn"
            aria-label="Search candidates"
            title="Search"
          >
            <Search className="h-4 w-4" aria-hidden />
          </button>
        </form>
        {canAddCandidates ? (
          <Button size="md" onClick={openAddCandidateModal}>
            <Plus className="h-4 w-4" />
            Add candidates
          </Button>
        ) : null}
      </div>
    ),
    [canAddCandidates, commitSearch, openAddCandidateModal, searchInput],
  );

  usePageHeaderActionsToolbar(pageHeaderActionsToolbar);

  return (
    <>
    <div className="all-candidates-page space-y-3">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="all-candidates-summary">
        <div className="all-candidates-summary__text">
          <span className="all-candidates-summary__title">Jobs with candidates</span>
          <span className="all-candidates-summary__meta">
            {listTotal > 0
              ? `Showing ${pageStart}-${pageEnd} of ${listTotal} candidates`
              : "No candidates found"}
            {appliedSearch ? ` for “${appliedSearch}”` : null}
          </span>
        </div>
        <div className="all-candidates-filters">
          <FacetSelect
            ariaLabel="Filter by company"
            allLabel="All companies"
            value={company}
            options={companyOptions}
            onChange={(value) => updateQuery({ [COMPANY_QUERY]: value || null })}
          />
          <FacetSelect
            ariaLabel="Filter by job"
            allLabel="All jobs"
            value={jobId}
            options={jobOptions}
            onChange={(value) => updateQuery({ [JOB_QUERY]: value || null })}
          />
          {hasFilters ? (
            <Button size="md" variant="secondary" onClick={clearFilters}>
              Clear
            </Button>
          ) : null}
        </div>
      </div>

      {/* Status tabs */}
      <div className="all-candidates-tabs">
        <div className="all-candidates-tabs__row">
          <div
            className="segmented-control w-max max-w-full"
            role="tablist"
            aria-label="Filter applicants by status"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeStatus === ALL_FILTER}
              data-active={activeStatus === ALL_FILTER}
              onClick={() => updateActiveStatus(ALL_FILTER)}
              className="segmented-control__item"
            >
              <span>All</span>
              <span className="segmented-control__count">{allCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeStatus === REJECTED_FILTER}
              data-active={activeStatus === REJECTED_FILTER}
              onClick={() => updateActiveStatus(REJECTED_FILTER)}
              className="segmented-control__item"
            >
              <span>Rejected</span>
              <span className="segmented-control__count">
                {data?.facets.rejected ?? 0}
              </span>
            </button>
            {stageTabs.map(([label, tab]) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={activeStatus === label}
                data-active={activeStatus === label}
                onClick={() => updateActiveStatus(label)}
                className="segmented-control__item"
              >
                <span>{label}</span>
                <span className="segmented-control__count">{tab.count}</span>
              </button>
            ))}
          </div>
          <div className="all-candidates-pagination all-candidates-pagination--inline">
            <div className="all-candidates-pagination__actions">
              <button
                type="button"
                className="all-candidates-pagination__nav"
                onClick={() => updatePagination(page - 1)}
                disabled={!hasPreviousPage || loading}
              >
                Previous
              </button>
              {paginationItems.map((item, index) =>
                item === "ellipsis" ? (
                  <span
                    key={`ellipsis-${index}`}
                    className="all-candidates-pagination__ellipsis"
                    aria-hidden
                  >
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className="all-candidates-pagination__page"
                    data-active={item === page}
                    onClick={() => updatePagination(item)}
                    disabled={loading}
                    aria-current={item === page ? "page" : undefined}
                    aria-label={`Go to page ${item + 1}`}
                  >
                    {item + 1}
                  </button>
                ),
              )}
              <button
                type="button"
                className="all-candidates-pagination__nav"
                onClick={() => updatePagination(page + 1)}
                disabled={!hasNextPage || loading}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table: rows arrive grouped by job, so a job's candidates sit together. */}
      <div className="all-candidates-table-wrap">
        {loading && rows.length > 0 ? (
          <div className="all-candidates-table-overlay" aria-live="polite" aria-busy="true">
            <div className="all-candidates-table-overlay__card">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Loading…</span>
            </div>
          </div>
        ) : null}
        <table className="all-candidates-table">
          <thead>
            <tr>
              <th className="w-[200px] px-3 py-3">Candidate</th>
              <th className="w-[200px] px-3 py-3">Job</th>
              <th className="px-3 py-3 w-[140px]">Stage</th>
              <th className="px-3 py-3 w-[120px]">Rating</th>
              <th className="px-3 py-3">Recruiter</th>
              <th className="px-3 py-3">Created</th>
              <th className="px-3 py-3">Company</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
                  <tr>
                <td className="text-sm text-[var(--text-muted)]" colSpan={7}>
                      <div className="flex items-center gap-2 py-8">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading…
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                <td className="text-sm text-[var(--text-muted)]" colSpan={7}>
                      {hasFilters || activeStatus !== ALL_FILTER
                        ? "No candidates match your search and filters."
                        : "No candidates yet."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <tr
                      key={`${row.job_id}-${row.candidate_id}`}
                      data-job-start={
                        index > 0 && rows[index - 1].job_id !== row.job_id
                          ? "true"
                          : undefined
                      }
                    >
                  <td className="max-w-[200px] px-3 py-3">
                        <CandidateListRow
                          name={row.name}
                          profileImageUrl={row.profile_image_url}
                          linkedinProfileImageUrl={row.linkedin_profile_image_url}
                          linkedinProfileUrls={row.linkedin_profile_urls}
                          source={row.candidate_source}
                          showSource={showCandidateSourceTag}
                          onClick={() => {
                            navigate(
                              buildCandidateDetailsPath(row.candidate_id, {
                                jobId: String(row.job_id),
                                source: formatCandidateSourceLabel(
                                  row.candidate_source,
                                ),
                              }),
                              {
                                state: {
                                  candidateReturnTo: {
                                    pathname: "/candidates/jobs-with-candidates",
                                    search: searchParams.toString(),
                                  },
                                } satisfies {
                                  candidateReturnTo: CandidateDetailsReturnTo;
                                },
                              },
                            );
                          }}
                        />
                      </td>
                  <td className="max-w-[200px] px-3 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="all-candidates-job-icon">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1 overflow-hidden">
                            <div
                              className="truncate text-sm font-semibold text-[var(--text-primary)]"
                              title={row.job_title?.trim() || "Untitled job"}
                            >
                              {row.job_title?.trim() || "Untitled job"}
                            </div>
                            <div className="truncate text-xs text-[var(--text-muted)]" title={`Job ID: ${row.job_id}`}>
                              Job ID: {row.job_id}
                            </div>
                          </div>
                        </div>
                      </td>
                  <td className="px-3 py-3 align-middle">
                        <span
                          className={cn(
                            "candidate-row-status-pill",
                            candidateStatusPillModifier(row.candidate_status),
                          )}
                          title={row.candidate_status?.trim() || undefined}
                        >
                          <span className="truncate">{formatCandidateStatusLabel(row.candidate_status)}</span>
                        </span>
                      </td>
                  <td className="px-3 py-3 align-middle">
                        <RatingStarsCell
                          rating={row.rating}
                          ratingColor={normalizeRatingColor(row.rating_color)}
                        />
                      </td>
                  <td className="px-3 py-3">
                    <RecruiterCell job={row} />
                      </td>
                  <td className="text-sm text-[var(--text-muted)]">
                        {formatIsoDate(row.created_at ?? undefined)}
                      </td>
                  <td className="text-sm font-semibold text-[var(--text-primary)]">
                        {row.client?.trim() || "—"}
                      </td>
                    </tr>
                  ))
                )}
          </tbody>
        </table>
      </div>
    </div>

      {addCandidateModalOpen
        ? createPortal(
            <div className="fixed inset-0 z-[10000]" role="presentation">
              <div
                className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
                onClick={closeAddCandidateModal}
                aria-hidden
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
                <div
                  className="app-portal pointer-events-auto flex h-[min(90vh,calc(100dvh-3rem))] max-h-[min(90vh,calc(100dvh-3rem))] w-full max-w-[min(96vw,1320px)] flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <AddCandidatesPage
                    embedded
                    restorePending={addCandidateRestore}
                    onRequestClose={closeAddCandidateModal}
                    onCandidateSaved={() => setReloadKey((k) => k + 1)}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
