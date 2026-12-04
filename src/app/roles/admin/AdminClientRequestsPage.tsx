import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Briefcase,
  Building2,
  Calendar,
  ChevronDown,
  Clock,
  Eye,
  FileText,
  Mail,
  Search,
  User,
} from "lucide-react";
import { apiJson } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { isCompanyScopedRole, type UserRole } from "../../auth/types";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Input";
import { Modal } from "../../ui/Modal";
import { Select } from "../../ui/Select";
import { cn } from "../../ui/cn";
import { buildCandidateDetailsPath } from "../../shared/candidateDetailApi";
import {
  formatClientRequestDate,
  formatClientRequestDateParts,
  formatClientRequestDateTime,
  isOfferClientRequestType,
  parseClientRequestApiDate,
  parseOfferEquipmentDetails,
  parseProposedInterviewSlots,
  parseStringArrayField,
  proposedInterviewSlotsHint,
} from "../../shared/clientRequestDisplay";

type ClientRequestStatus =
  | "pending"
  | "approved"
  | "scheduled"
  | "rescheduled"
  | "rejected";
type ClientRequestStatusFilter = "" | ClientRequestStatus;

type ClientRequestRow = {
  request_id: number;
  candidate_id?: number;
  candidate_name?: string;
  company_id?: number;
  requested_by_user_id?: string;
  client_name?: string;
  client_email?: string;
  company_name?: string;
  scheduled_interview_at?: string;
  rescheduled_interview_at?: string;
  request_description?: string;
  request_type?: string;
  request_status: ClientRequestStatusFilter;
  position_title?: string | null;
  is_read?: boolean;
  created_at?: string;
  proposed_interview_slots?: string[];
  start_date?: string | null;
  provide_equipment?: boolean | null;
  offer_equipment_details?: string[];
  job_equipment?: string[];
  offer_description?: string[];
};

const STATUS_OPTIONS: ClientRequestStatus[] = [
  "pending",
  "approved",
  "scheduled",
  "rescheduled",
  "rejected",
];

function parseRequestId(obj: Record<string, unknown>): number | null {
  const id = obj.request_id ?? obj.client_request_id ?? obj.id;
  if (typeof id === "number" && Number.isFinite(id)) return id;
  if (typeof id === "string") {
    const n = parseInt(id, 10);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

function normalizeStatus(v: unknown): ClientRequestStatusFilter {
  const s = typeof v === "string" ? v.toLowerCase().trim() : "";
  if (
    s === "pending" ||
    s === "approved" ||
    s === "scheduled" ||
    s === "rescheduled" ||
    s === "rejected"
  ) {
    return s;
  }
  return "";
}

function toDatetimeLocalValue(iso?: string): string {
  const d = parseClientRequestApiDate(iso);
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseRows(raw: unknown): ClientRequestRow[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Array.isArray((raw as { client_requests?: unknown[] }).client_requests)
        ? (raw as { client_requests: unknown[] }).client_requests
        : Array.isArray((raw as { requests?: unknown[] }).requests)
          ? (raw as { requests: unknown[] }).requests
          : Array.isArray((raw as { items?: unknown[] }).items)
            ? (raw as { items: unknown[] }).items
            : []
      : [];

  return list
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const obj = entry as Record<string, unknown>;
      const request_id = parseRequestId(obj);
      if (request_id == null) return null;
      return {
        request_id,
        candidate_id:
          typeof obj.candidate_id === "number"
            ? obj.candidate_id
            : typeof obj.candidate_id === "string" && /^\d+$/.test(obj.candidate_id)
              ? parseInt(obj.candidate_id, 10)
              : undefined,
        candidate_name:
          typeof obj.candidate_name === "string" ? obj.candidate_name : undefined,
        company_id:
          typeof obj.company_id === "number"
            ? obj.company_id
            : typeof obj.company_id === "string" && /^\d+$/.test(obj.company_id)
              ? parseInt(obj.company_id, 10)
              : undefined,
        requested_by_user_id:
          typeof obj.requested_by_user_id === "string"
            ? obj.requested_by_user_id
            : typeof obj.user_uuid === "string"
              ? obj.user_uuid
              : undefined,
        position_title:
          typeof obj.position_title === "string"
            ? obj.position_title
            : obj.position_title === null
              ? null
              : undefined,
        client_name:
          typeof obj.client_name === "string" ? obj.client_name : undefined,
        client_email: typeof obj.client_email === "string" ? obj.client_email : undefined,
        company_name: typeof obj.company_name === "string" ? obj.company_name : undefined,
        scheduled_interview_at:
          typeof obj.scheduled_interview_at === "string"
            ? obj.scheduled_interview_at
            : undefined,
        rescheduled_interview_at:
          typeof obj.rescheduled_interview_at === "string"
            ? obj.rescheduled_interview_at
            : undefined,
        request_description:
          typeof obj.request_description === "string" ? obj.request_description : undefined,
        request_type:
          typeof obj.request_type === "string"
            ? obj.request_type
            : typeof obj.source === "string"
              ? obj.source
              : undefined,
        request_status: normalizeStatus(obj.request_status ?? obj.status),
        is_read: typeof obj.is_read === "boolean" ? obj.is_read : undefined,
        created_at: typeof obj.created_at === "string" ? obj.created_at : undefined,
        proposed_interview_slots: parseProposedInterviewSlots(
          obj.proposed_interview_slots,
        ),
        start_date:
          typeof obj.start_date === "string"
            ? obj.start_date
            : obj.start_date === null
              ? null
              : undefined,
        provide_equipment:
          typeof obj.provide_equipment === "boolean"
            ? obj.provide_equipment
            : obj.provide_equipment === null
              ? null
              : undefined,
        offer_equipment_details: parseOfferEquipmentDetails(
          obj.offer_equipment_details,
        ),
        job_equipment: parseStringArrayField(obj.job_equipment),
        offer_description: parseStringArrayField(obj.offer_description),
      } as ClientRequestRow;
    })
    .filter((x): x is ClientRequestRow => x != null)
    .sort((a, b) => {
      const ta = parseClientRequestApiDate(a.created_at)?.getTime() ?? 0;
      const tb = parseClientRequestApiDate(b.created_at)?.getTime() ?? 0;
      return tb - ta;
    });
}

function requestTypeLabel(v: string | undefined): string {
  if (!v) return "Client request";
  const t = v.toLowerCase().replace(/_/g, " ");
  if (t.includes("interview")) return "Interview Request";
  if (t.includes("offer")) return "Offer Request";
  return t.replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusLabel(status: ClientRequestStatusFilter): string {
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusBadgeClass(status: ClientRequestStatusFilter): string {
  if (status === "pending") return "client-request-badge--pending";
  if (status === "approved") return "client-request-badge--approved";
  if (status === "scheduled") return "client-request-badge--scheduled";
  if (status === "rescheduled") return "client-request-badge--rescheduled";
  if (status === "rejected") return "client-request-badge--rejected";
  return "client-request-badge--neutral";
}

function interviewDateSource(row: ClientRequestRow): string | undefined {
  if (row.request_status === "rejected") return undefined;
  if (row.rescheduled_interview_at) {
    return row.rescheduled_interview_at;
  }
  return row.scheduled_interview_at;
}

function interviewDateLabel(row: ClientRequestRow): string | null {
  if (row.rescheduled_interview_at) return "Rescheduled";
  const altHint = proposedInterviewSlotsHint(row.proposed_interview_slots?.length ?? 0);
  if (row.scheduled_interview_at) {
    return altHint ? `Primary · ${altHint}` : "Primary";
  }
  if (altHint) return altHint;
  return null;
}

function DateTimeCell({
  value,
  hint,
}: {
  value?: string;
  hint?: string | null;
}) {
  const parts = formatClientRequestDateParts(value);
  if (!parts) {
    return <span className="client-requests-table__empty-date">—</span>;
  }
  return (
    <div className="client-requests-table__datetime">
      {hint ? (
        <span className="client-requests-table__datetime-hint">{hint}</span>
      ) : null}
      <span className="client-requests-table__date">{parts.date}</span>
      <span className="client-requests-table__time">{parts.time}</span>
    </div>
  );
}

type StatusPillDropdownProps = {
  row: ClientRequestRow;
  status: ClientRequestStatusFilter;
  updating: boolean;
  readOnly?: boolean;
  onStatusChange: (row: ClientRequestRow, status: ClientRequestStatus) => void;
};

function StatusPillDropdown({
  row,
  status,
  updating,
  readOnly,
  onStatusChange,
}: StatusPillDropdownProps) {
  const effectiveStatus = status || "pending";

  if (readOnly) {
    return (
      <span
        className={cn("client-request-badge", statusBadgeClass(effectiveStatus))}
      >
        {statusLabel(effectiveStatus)}
      </span>
    );
  }

  return (
    <div className="client-request-status-dropdown">
      <select
        className={cn(
          "client-request-status-dropdown__select",
          "client-request-badge",
          statusBadgeClass(effectiveStatus),
        )}
        value={effectiveStatus}
        disabled={updating}
        aria-label={`Change status for request ${row.request_id}`}
        onChange={(e) => {
          const next = e.target.value as ClientRequestStatus;
          if (next !== effectiveStatus) {
            onStatusChange(row, next);
          }
        }}
      >
        {STATUS_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {statusLabel(option)}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        className="client-request-status-dropdown__chevron"
        aria-hidden
      />
    </div>
  );
}

function candidateInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

type DetailRowProps = {
  label: string;
  children: ReactNode;
  icon?: ReactNode;
};

function DetailRow({ label, children, icon }: DetailRowProps) {
  return (
    <div className="client-request-detail-row">
      <span className="client-request-detail-row__label">
        {icon ? (
          <span className="client-request-detail-row__icon" aria-hidden>
            {icon}
          </span>
        ) : null}
        {label}
      </span>
      <span className="client-request-detail-row__value">{children}</span>
    </div>
  );
}

type ClientRequestDetailModalProps = {
  row: ClientRequestRow | null;
  isCompanyHistoryView?: boolean;
  onClose: () => void;
};

function ClientRequestDetailModal({
  row,
  isCompanyHistoryView = false,
  onClose,
}: ClientRequestDetailModalProps) {
  const status = row?.request_status || "pending";
  const candidateName = row?.candidate_name?.trim() || "—";
  const companyName = row?.company_name?.trim() || "—";
  const positionTitle = row?.position_title?.trim() || null;
  const description = row?.request_description?.trim();
  const isOffer = isOfferClientRequestType(row?.request_type);
  const proposedSlots = row?.proposed_interview_slots ?? [];
  const jobEquipment =
    row?.job_equipment?.length ? row.job_equipment : [];
  const offerSpecs =
    row?.offer_description?.length
      ? row.offer_description
      : row?.offer_equipment_details ?? [];
  const subtitleSecondary = isCompanyHistoryView
    ? positionTitle || requestTypeLabel(row?.request_type)
    : companyName;

  return (
    <Modal
      open={row != null}
      onClose={onClose}
      title="Request details"
      description={
        row
          ? `${requestTypeLabel(row.request_type)} · #${row.request_id}`
          : undefined
      }
      surface="form"
      contentClassName="client-request-detail-modal__dialog"
      bodyClassName="client-request-detail-modal__body"
      footer={
        row?.candidate_id != null ? (
          <Link
            to={buildCandidateDetailsPath(row.candidate_id)}
            className="btn btn-primary w-full sm:w-auto"
            onClick={onClose}
          >
            View candidate profile
          </Link>
        ) : undefined
      }
      footerClassName="client-request-detail-modal__footer"
    >
      {row ? (
        <div className="client-request-detail-modal">
          <section className="card client-request-detail-modal__hero">
            <div className="client-request-detail-modal__hero-inner">
              <div className="client-request-detail-modal__avatar">
                {candidateInitials(candidateName)}
              </div>
              <div className="client-request-detail-modal__hero-info">
                <div className="client-request-detail-modal__badges">
                  <span className="eyebrow">
                    {isCompanyHistoryView ? "Your request" : "Client request"}
                  </span>
                  <span
                    className={cn(
                      "client-request-badge",
                      statusBadgeClass(status),
                    )}
                  >
                    {statusLabel(status)}
                  </span>
                  {!isCompanyHistoryView && row.is_read === false ? (
                    <span className="client-request-detail-modal__unread-pill">
                      Unread
                    </span>
                  ) : null}
                </div>
                <h2 className="client-request-detail-modal__name">
                  {candidateName}
                  <span className="accent-dot" aria-hidden />
                </h2>
                <p className="client-request-detail-modal__subtitle">
                  {requestTypeLabel(row.request_type)}
                  {subtitleSecondary ? (
                    <>
                      <span className="client-request-detail-modal__subtitle-sep">
                        ·
                      </span>
                      {subtitleSecondary}
                    </>
                  ) : null}
                </p>
                <div className="client-request-detail-modal__hero-meta">
                  <span>Request #{row.request_id}</span>
                  <span>Created {formatClientRequestDateTime(row.created_at)}</span>
                </div>
              </div>
            </div>
          </section>

          <div className="client-request-detail-modal__grid">
            <section className="client-request-detail-modal__card">
              <h3 className="client-request-detail-modal__section-title">
                <User className="h-4 w-4" strokeWidth={2} aria-hidden />
                {isCompanyHistoryView ? "Request" : "People"}
              </h3>
              <div className="client-request-detail-modal__rows">
                <DetailRow label="Candidate">
                  {row.candidate_id != null ? (
                    <Link
                      to={buildCandidateDetailsPath(row.candidate_id)}
                      className="client-request-detail-row__link"
                      onClick={onClose}
                    >
                      {candidateName}
                    </Link>
                  ) : (
                    candidateName
                  )}
                </DetailRow>
                {isCompanyHistoryView ? (
                  <DetailRow
                    label="Position"
                    icon={<Briefcase className="h-3.5 w-3.5" strokeWidth={2} />}
                  >
                    {positionTitle || "—"}
                  </DetailRow>
                ) : (
                  <>
                    <DetailRow
                      label="Client"
                      icon={<User className="h-3.5 w-3.5" strokeWidth={2} />}
                    >
                      {row.client_name?.trim() || "—"}
                    </DetailRow>
                    <DetailRow
                      label="Email"
                      icon={<Mail className="h-3.5 w-3.5" strokeWidth={2} />}
                    >
                      {row.client_email?.trim() ? (
                        <a
                          href={`mailto:${row.client_email.trim()}`}
                          className="client-request-detail-row__link"
                        >
                          {row.client_email.trim()}
                        </a>
                      ) : (
                        "—"
                      )}
                    </DetailRow>
                    <DetailRow
                      label="Company"
                      icon={<Building2 className="h-3.5 w-3.5" strokeWidth={2} />}
                    >
                      {companyName}
                    </DetailRow>
                  </>
                )}
              </div>
            </section>

            <section className="client-request-detail-modal__card">
              <h3 className="client-request-detail-modal__section-title">
                <Calendar className="h-4 w-4" strokeWidth={2} aria-hidden />
                {isOffer ? "Offer details" : "Schedule"}
              </h3>
              <div className="client-request-detail-modal__rows">
                {isOffer ? (
                  <>
                    <DetailRow label="Suggested start date">
                      <span
                        className={cn(
                          row.start_date && "client-request-detail-row__datetime",
                        )}
                      >
                        {formatClientRequestDate(row.start_date)}
                      </span>
                    </DetailRow>
                    <DetailRow label="Provide equipment">
                      {row.provide_equipment == null
                        ? "—"
                        : row.provide_equipment
                          ? "Yes"
                          : "No"}
                    </DetailRow>
                    {row.provide_equipment && jobEquipment.length > 0 ? (
                      <DetailRow label="Equipment">
                        <ul className="client-request-detail-modal__equipment-list client-request-detail-modal__chip-list">
                          {jobEquipment.map((item) => (
                            <li key={item}>
                              <span className="client-request-detail-modal__chip">
                                {item}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </DetailRow>
                    ) : null}
                    {row.provide_equipment && offerSpecs.length > 0 ? (
                      <DetailRow label="Equipment specifications">
                        <ul className="client-request-detail-modal__equipment-list">
                          {offerSpecs.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </DetailRow>
                    ) : null}
                  </>
                ) : (
                  <>
                    <DetailRow label="Primary interview time">
                      <span
                        className={cn(
                          row.scheduled_interview_at &&
                            "client-request-detail-row__datetime",
                        )}
                      >
                        {formatClientRequestDateTime(row.scheduled_interview_at)}
                      </span>
                    </DetailRow>
                    {proposedSlots.length > 0 ? (
                      <DetailRow label="Alternative times">
                        <ul className="client-request-detail-modal__slot-list">
                          {proposedSlots.map((slot, index) => (
                            <li
                              key={`${slot}-${index}`}
                              className="client-request-detail-row__datetime"
                            >
                              {formatClientRequestDateTime(slot)}
                            </li>
                          ))}
                        </ul>
                      </DetailRow>
                    ) : null}
                    <DetailRow label="Rescheduled interview">
                      <span
                        className={cn(
                          row.rescheduled_interview_at &&
                            "client-request-detail-row__datetime",
                        )}
                      >
                        {formatClientRequestDateTime(row.rescheduled_interview_at)}
                      </span>
                    </DetailRow>
                  </>
                )}
              </div>
            </section>
          </div>

          <section className="client-request-detail-modal__card client-request-detail-modal__card--message">
            <h3 className="client-request-detail-modal__section-title">
              <FileText className="h-4 w-4" strokeWidth={2} aria-hidden />
              Request message
            </h3>
            <div className="client-request-detail-modal__message">
              {description ? (
                <p>{description}</p>
              ) : (
                <p className="client-request-detail-modal__message-empty">
                  No message provided.
                </p>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </Modal>
  );
}

export function AdminClientRequestsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const isCompanyHistoryView =
    user?.role != null && isCompanyScopedRole(user.role as UserRole);
  const [rows, setRows] = useState<ClientRequestRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ClientRequestStatusFilter>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [rescheduleDraft, setRescheduleDraft] = useState<{
    requestId: number;
    at: string;
  } | null>(null);
  const [detailRow, setDetailRow] = useState<ClientRequestRow | null>(null);
  const highlightRequestId =
    ((location.state as { highlightRequestId?: number } | null)?.highlightRequestId ??
      null);

  const fetchRequests = useCallback(async () => {
    if (!user?.id) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const endpoint = isCompanyHistoryView
        ? "/client-requests/history"
        : "/client-requests";
      const statusesToFetch: ClientRequestStatus[] = statusFilter
        ? [statusFilter]
        : STATUS_OPTIONS;

      const results = await Promise.all(
        statusesToFetch.map(async (status) => {
          const qs = new URLSearchParams({
            user_uuid: user.id,
            status,
          });
          const res = await apiJson<unknown>(`${endpoint}?${qs.toString()}`);
          return parseRows(res);
        }),
      );

      const byId = new Map<number, ClientRequestRow>();
      for (const list of results) {
        for (const row of list) {
          byId.set(row.request_id, row);
        }
      }
      setRows([...byId.values()]);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Failed to load client requests";
      setError(msg);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [isCompanyHistoryView, statusFilter, user?.id]);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (!user?.id) return;
    const timer = window.setInterval(() => {
      void fetchRequests();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchRequests, user?.id]);

  const pendingCount = useMemo(
    () => rows.filter((r) => r.request_status === "pending").length,
    [rows],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      return (
        (r.client_name?.toLowerCase().includes(q) ?? false) ||
        (r.candidate_name?.toLowerCase().includes(q) ?? false) ||
        (r.company_name?.toLowerCase().includes(q) ?? false) ||
        (r.client_email?.toLowerCase().includes(q) ?? false) ||
        (r.position_title?.toLowerCase().includes(q) ?? false) ||
        (r.request_description?.toLowerCase().includes(q) ?? false) ||
        (r.request_type?.toLowerCase().includes(q) ?? false) ||
        (r.request_status?.toLowerCase().includes(q) ?? false) ||
        String(r.request_id).includes(q) ||
        (r.candidate_id != null && String(r.candidate_id).includes(q))
      );
    });
  }, [rows, searchQuery]);

  const updateStatus = useCallback(
    async (
      requestId: number,
      status: ClientRequestStatus,
      rescheduledInterviewAt?: string,
    ) => {
      setUpdatingId(requestId);
      setError(null);
      try {
        const body: Record<string, string> = { status, request_status: status };
        if (status === "rescheduled" && rescheduledInterviewAt) {
          body.rescheduled_interview_at = rescheduledInterviewAt;
        }
        await apiJson(`/client-requests/${requestId}/status`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setRows((prev) =>
          prev.map((item) =>
            item.request_id === requestId
              ? {
                  ...item,
                  request_status: status,
                  ...(status === "rescheduled" && rescheduledInterviewAt
                    ? { rescheduled_interview_at: rescheduledInterviewAt }
                    : {}),
                }
              : item,
          ),
        );
        setRescheduleDraft(null);
        setDetailRow((prev) =>
          prev?.request_id === requestId
            ? {
                ...prev,
                request_status: status,
                ...(status === "rescheduled" && rescheduledInterviewAt
                  ? { rescheduled_interview_at: rescheduledInterviewAt }
                  : {}),
              }
            : prev,
        );
      } catch (err: unknown) {
        const msg =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to update request status";
        setError(msg);
      } finally {
        setUpdatingId(null);
      }
    },
    [],
  );

  const handleStatusSelect = useCallback(
    (row: ClientRequestRow, status: ClientRequestStatus) => {
      if (status === "rescheduled") {
        setRescheduleDraft({
          requestId: row.request_id,
          at: toDatetimeLocalValue(
            row.rescheduled_interview_at ?? row.scheduled_interview_at,
          ),
        });
        return;
      }
      void updateStatus(row.request_id, status);
    },
    [updateStatus],
  );

  const closeRescheduleModal = useCallback(() => {
    setRescheduleDraft(null);
  }, []);

  const activeRescheduleRow = useMemo(
    () =>
      rescheduleDraft
        ? rows.find((r) => r.request_id === rescheduleDraft.requestId)
        : undefined,
    [rows, rescheduleDraft],
  );

  const handleRescheduleSave = useCallback(() => {
    if (!rescheduleDraft) return;
    if (!rescheduleDraft.at) {
      setError("Please select a new interview date and time.");
      return;
    }
    const scheduledDate = parseClientRequestApiDate(rescheduleDraft.at);
    if (!scheduledDate) {
      setError("Invalid interview date and time.");
      return;
    }
    void updateStatus(
      rescheduleDraft.requestId,
      "rescheduled",
      scheduledDate.toISOString(),
    );
  }, [rescheduleDraft, updateStatus]);

  return (
    <div className="client-requests-page">
      <div className="client-requests-toolbar">
        <div className="input-with-icon client-requests-search">
          <Search size={16} strokeWidth={2} aria-hidden />
          <Input
            type="search"
            placeholder={
              isCompanyHistoryView
                ? "Search by candidate, position, or message..."
                : "Search by candidate, client, company, email..."
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search client requests"
          />
        </div>

        <div className="client-requests-toolbar__filters">
          <div className="client-requests-filter">
            <label className="client-requests-filter__label" htmlFor="client-requests-filter">
              Filter by status
            </label>
            <div className="client-requests-filter__select-wrap">
              <Select
                id="client-requests-filter"
                className="client-requests-filter__select"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as ClientRequestStatusFilter)
                }
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="scheduled">Scheduled</option>
                <option value="rescheduled">Rescheduled</option>
                <option value="rejected">Rejected</option>
              </Select>
              <ChevronDown
                size={16}
                className="client-requests-filter__chevron"
                aria-hidden
              />
            </div>
          </div>

          <span className="client-requests-pending-pill">
            <Clock size={14} strokeWidth={2} aria-hidden />
            {isCompanyHistoryView
              ? `Requests: ${rows.length}`
              : `Pending: ${pendingCount}`}
          </span>
        </div>
      </div>

      {error ? (
        <div className="client-requests-alert" role="alert">
          {error}
        </div>
      ) : null}

      <div className="client-requests-table-wrap">
        {loading ? (
          <div className="client-requests-empty">
            {isCompanyHistoryView ? "Loading your requests…" : "Loading client requests…"}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="client-requests-empty">
            {isCompanyHistoryView ? "No requests found." : "No client requests found."}
          </div>
        ) : (
          <table
            className={cn(
              "client-requests-table",
              isCompanyHistoryView && "client-requests-table--company",
            )}
          >
            <thead>
              <tr>
                <th>Request</th>
                <th>Candidate</th>
                {isCompanyHistoryView ? <th>Position</th> : null}
                {!isCompanyHistoryView ? <th>Client</th> : null}
                {!isCompanyHistoryView ? <th>Company</th> : null}
                <th>Status</th>
                <th>Interview</th>
                <th>{isCompanyHistoryView ? "Requested" : "Created"}</th>
                <th className="client-requests-table__th-view" aria-label="View details" />
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r) => {
                const status = r.request_status || "pending";

                return (
                  <tr
                    key={r.request_id}
                    className={cn(
                      !isCompanyHistoryView &&
                        r.is_read === false &&
                        "client-requests-table__row--unread",
                      highlightRequestId === r.request_id &&
                        "client-requests-table__row--highlight",
                    )}
                  >
                    <td>
                      <span className="client-requests-table__request-type-only">
                        {requestTypeLabel(r.request_type)}
                      </span>
                    </td>
                    <td>
                      {r.candidate_id != null ? (
                        <Link
                          to={buildCandidateDetailsPath(r.candidate_id)}
                          className="client-requests-table__candidate-name client-requests-table__candidate-link"
                        >
                          {r.candidate_name?.trim() || `Candidate #${r.candidate_id}`}
                        </Link>
                      ) : (
                        <span className="client-requests-table__candidate-name">
                          {r.candidate_name?.trim() || "—"}
                        </span>
                      )}
                    </td>
                    {isCompanyHistoryView ? (
                      <td>
                        <span className="client-requests-table__position">
                          {r.position_title?.trim() || "—"}
                        </span>
                      </td>
                    ) : null}
                    {!isCompanyHistoryView ? (
                      <td>
                        <div className="client-requests-table__client">
                          <span className="client-requests-table__client-name">
                            {r.client_name?.trim() || "—"}
                          </span>
                          <span className="client-requests-table__email">
                            {r.client_email?.trim() || "—"}
                          </span>
                        </div>
                      </td>
                    ) : null}
                    {!isCompanyHistoryView ? (
                      <td>
                        <span className="client-requests-table__company-only">
                          {r.company_name?.trim() || "—"}
                        </span>
                      </td>
                    ) : null}
                    <td>
                      <StatusPillDropdown
                        row={r}
                        status={status}
                        updating={updatingId === r.request_id}
                        readOnly={isCompanyHistoryView}
                        onStatusChange={handleStatusSelect}
                      />
                    </td>
                    <td>
                      <DateTimeCell
                        value={interviewDateSource(r)}
                        hint={interviewDateLabel(r)}
                      />
                    </td>
                    <td>
                      <DateTimeCell value={r.created_at} />
                    </td>
                    <td className="client-requests-table__view-cell">
                      <button
                        type="button"
                        className="jobs-icon-btn client-requests-table__view-btn"
                        aria-label={`View request ${r.request_id} details`}
                        onClick={() => setDetailRow(r)}
                      >
                        <Eye size={16} strokeWidth={2} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ClientRequestDetailModal
        row={detailRow}
        isCompanyHistoryView={isCompanyHistoryView}
        onClose={() => setDetailRow(null)}
      />

      <Modal
        open={rescheduleDraft != null}
        onClose={closeRescheduleModal}
        title={
          activeRescheduleRow
            ? requestTypeLabel(activeRescheduleRow.request_type)
            : "Reschedule interview"
        }
        description={
          activeRescheduleRow
            ? `Request #${activeRescheduleRow.request_id} · Pick a new date and time`
            : "Pick a new interview date and time"
        }
        surface="form"
        contentClassName="max-w-md"
        bodyClassName="client-request-reschedule-modal__body"
        footer={
          rescheduleDraft ? (
            <div className="client-request-reschedule-modal__footer">
              <Button
                type="button"
                variant="secondary"
                className="flex-1 sm:flex-none"
                disabled={updatingId === rescheduleDraft.requestId}
                onClick={closeRescheduleModal}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1 sm:flex-none"
                disabled={updatingId === rescheduleDraft.requestId}
                onClick={handleRescheduleSave}
              >
                {updatingId === rescheduleDraft.requestId ? "Saving…" : "Save"}
              </Button>
            </div>
          ) : undefined
        }
        footerClassName="client-request-reschedule-modal__footer-wrap"
      >
        {rescheduleDraft ? (
          <div className="client-request-reschedule-modal__field">
            <label
              htmlFor="client-request-reschedule-at"
              className="form-field-label"
            >
              New interview date & time
            </label>
            <div className="client-request-reschedule__datetime">
              <Input
                id="client-request-reschedule-at"
                type="datetime-local"
                className="client-request-reschedule__input"
                value={rescheduleDraft.at}
                disabled={updatingId === rescheduleDraft.requestId}
                onChange={(e) =>
                  setRescheduleDraft((prev) =>
                    prev ? { ...prev, at: e.target.value } : prev,
                  )
                }
              />
              <button
                type="button"
                className="client-request-reschedule__calendar-btn"
                disabled={updatingId === rescheduleDraft.requestId}
                aria-label="Open date and time picker"
                onClick={() => {
                  const el = document.getElementById(
                    "client-request-reschedule-at",
                  ) as HTMLInputElement | null;
                  if (!el) return;
                  if (typeof el.showPicker === "function") {
                    el.showPicker();
                  } else {
                    el.focus();
                    el.click();
                  }
                }}
              >
                <Calendar size={18} strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
