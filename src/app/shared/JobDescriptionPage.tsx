import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileCheck,
  FileText,
  Info,
  Layers2,
  Inbox,
  List,
  Mail,
  MessageSquare,
  Plus,
  StickyNote,
  Tag,
  Trash2,
  X,
  GripVertical,
  UserCheck,
  Users,
} from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFormData, apiJson } from "../api/client";
import {
  getCountryCode,
  getCurrencyForCountry,
} from "../data/countryCurrency";
import { useAuth } from "../auth/AuthContext";
import {
  toBackendCreatedByType,
  type ApiCreatedByRole,
  type UserRole,
} from "../auth/types";
import { AIGenerateButton } from "../components/AIGenerateButton";
import { ApiDropdown } from "../components/ApiDropdown";
import { RecruitersMultiSelect } from "../components/RecruitersMultiSelect";
import {
  LocationSelector,
  deriveCountryNamesFromStateCodes,
} from "../components/LocationSelector";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader } from "../ui/Card";
import { Input } from "../ui/Input";
import { Modal, ModalFooter } from "../ui/Modal";
import { RichTextEditor } from "../ui/RichTextEditor";
import { Select } from "../ui/Select";
import { Textarea } from "../ui/Textarea";
import { useToast } from "../ui/Toast";
import { cn } from "../ui/cn";
import {
  applyJobDescriptionPrefill,
  appendOpenaiCostingId,
  buildLocationIdsListPayload,
  collectOpenaiCostingIds,
  jobDescriptionPrefillHasValues,
  type JobDescriptionLocationState,
  type JobDescriptionPrefill,
  type KanbanJobLocationState,
} from "./jobDescriptionPrefill";
import {
  buildDraftFromJobFullJob,
  buildStagesHydrationFromApi,
  type StageItemHydration,
  type TriggerInfoHydration,
} from "./jobFullEditHydration";
import {
  parseRecruiterIdsForApi,
  pendingRecruiterNamesFromJob,
  resolveRecruiterIdsByNames,
} from "./jobRecruiters";
import { getSalaryAmountError, getSalaryRangeError } from "./salaryValidation";
import { parseUserInteger, parseUserNumber } from "./numericInput";

type Tab = "description" | "stages";
type JobDescriptionPageProps = {
  embedded?: boolean;
  initialPrefill?: JobDescriptionPrefill | null;
  initialJobFull?: JobDescriptionLocationState["jobFullEdit"];
  onRequestClose?: () => void;
  /** If set, the embedded footer uses "Save & Close" and calls this after a successful save. */
  onSaveAndClose?: () => void | Promise<void>;
  /**
   * When true (manual create after expired LinkedIn cookie), save the job/stages
   * and call `/linkedin-agent/create-job-batch` instead of `/sourcing/jobs/start/queue`.
   */
  skipLinkedInSourcing?: boolean;
};

type Company = {
  company_id: number;
  company_uuid: string;
  company_name: string;
};
type Recruiter = { recruiter_id: number; name: string };
type JobStatus = "active" | "draft" | "closed";
type StartLinkedInSourcingPayload = {
  job_id: number;
  max_candidates: number;
  user_uuid: string;
  selected_location: number[];
};
type CreateLinkedInJobBatchPayload = {
  user_id: string;
  job_batch_name: string;
  job_description: string;
  target_candidates: number;
  expected_salary: number;
  calendly_link: string;
  core_skills: string[];
  msg_template: string;
  keywords: string;
  selected_location: number[];
};

type LinkedInScrapeJobReportPayload = {
  user_id: string;
  job_title: string;
  reason: string;
};

type StageTriggerAttachmentUploadResponse = {
  gcs_url: string;
  object_path: string;
  filename: string;
  content_type: string;
};

const JOB_STATUS_OPTIONS: JobStatus[] = ["active", "draft", "closed"];

function normalizeJobStatus(v: string | null | undefined): JobStatus {
  const status = (v ?? "active").trim().toLowerCase();
  if (status === "active" || status === "draft" || status === "closed") {
    return status;
  }
  return "active";
}

function titleCaseJobStatus(status: JobStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function JobDescriptionPage({
  embedded = false,
  initialPrefill = null,
  initialJobFull,
  onRequestClose,
  onSaveAndClose,
  skipLinkedInSourcing = false,
}: JobDescriptionPageProps = {}) {
  const { user } = useAuth();
  const { push: pushToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const closePage = useCallback(() => {
    if (onRequestClose) {
      onRequestClose();
      return;
    }
    navigate("/jobs");
  }, [navigate, onRequestClose]);
  const createdByTypeForApi = toBackendCreatedByType(
    (user?.role ?? "recruiter") as UserRole,
  );
  const [tab, setTab] = useState<Tab>("description");
  const [draft, setDraft] = useState({
    job_status: "active" as JobStatus,
    job_ad_title: "",
    job_description: "",
    selected_location_codes: [] as number[],
    remote_status: "no_remote",
    openings: "",
    salary_country: "",
    salary_min: "",
    salary_max: "",
    department: "",
    department_custom: "",
    job_tags: "",
    audience_type: "internal",
    priority: "medium",
    seniority_level: "mid",
    recruiter_ids: [] as string[],
    additional_users: [] as string[],
    client_company_id: "",
    notes: "",
    sourcing_candidates: "20",
  });

  // This project is US-only (currency + salary country).
  useEffect(() => {
    if (draft.salary_country === "United States") return;
    setDraft((d) => ({ ...d, salary_country: "United States" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currency = useMemo(
    () =>
      draft.salary_country
        ? getCurrencyForCountry(draft.salary_country)
        : undefined,
    [draft.salary_country],
  );

  const [companies, setCompanies] = useState<Company[]>([]);
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [recruitersLoading, setRecruitersLoading] = useState(false);
  const [companiesError, setCompaniesError] = useState<string | null>(null);
  const [recruitersError, setRecruitersError] = useState<string | null>(null);

  const [prefillPayload, setPrefillPayload] =
    useState<JobDescriptionPrefill | null>(null);
  const [openaiCostingIds, setOpenaiCostingIds] = useState<number[]>([]);

  const registerOpenaiCostingId = useCallback((id: number) => {
    setOpenaiCostingIds((prev) => appendOpenaiCostingId(prev, id));
  }, []);

  const pendingCompanyNameRef = useRef<string | null>(null);
  const pendingRecruiterNamesRef = useRef<string[] | null>(null);
  const pendingAdditionalUserNamesRef = useRef<string[] | null>(null);
  const [existingJobIdFromLoad, setExistingJobIdFromLoad] = useState<
    number | null
  >(null);
  const [stagesInitialHydration, setStagesInitialHydration] = useState<{
    stages: StageItemHydration[];
    stageTriggers: Record<string, TriggerInfoHydration[]>;
    stageVisibility: Record<string, boolean>;
  } | null>(null);

  const fetchCompanies = useCallback(async () => {
    if (!user?.id) return;
    setCompaniesLoading(true);
    setCompaniesError(null);
    try {
      const list = await apiJson<Company[]>(
        `/companies?user_uuid=${encodeURIComponent(user.id)}`,
      );
      setCompanies(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setCompaniesError(err?.message ?? "Failed to load companies");
      setCompanies([]);
    } finally {
      setCompaniesLoading(false);
    }
  }, [user?.id]);

  const fetchRecruiters = useCallback(async () => {
    if (!user?.id) return;
    setRecruitersLoading(true);
    setRecruitersError(null);
    try {
      const list = await apiJson<Recruiter[]>(
        `/recruiters?user_uuid=${encodeURIComponent(user.id)}`,
      );
      setRecruiters(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setRecruitersError(err?.message ?? "Failed to load recruiters");
      setRecruiters([]);
    } finally {
      setRecruitersLoading(false);
    }
  }, [user?.id]);

  useLayoutEffect(() => {
    if (embedded) {
      const full = initialJobFull;
      if (full?.job) {
        const { job, stages } = full;
        pendingCompanyNameRef.current =
          job.company_id != null
            ? null
            : job.client_company_name?.trim()
              ? job.client_company_name.trim()
              : null;
        pendingRecruiterNamesRef.current = pendingRecruiterNamesFromJob(job);
        {
          const hydrated = buildDraftFromJobFullJob(job);
          pendingAdditionalUserNamesRef.current =
            hydrated.additional_users.length > 0
              ? hydrated.additional_users
              : null;
          setDraft((d) => ({
            ...d,
            ...hydrated,
            additional_users: [],
          }));
        }
        setCreatedJobId(job.job_id);
        setExistingJobIdFromLoad(job.job_id);
        setStagesInitialHydration(buildStagesHydrationFromApi(stages ?? []));
        setTab("description");
        return;
      }
      if (initialPrefill && jobDescriptionPrefillHasValues(initialPrefill)) {
        setPrefillPayload(initialPrefill);
      }
      return;
    }
    const state = location.state as JobDescriptionLocationState | null;
    const full = state?.jobFullEdit;
    if (full?.job) {
      const { job, stages } = full;
      pendingCompanyNameRef.current =
        job.company_id != null
          ? null
          : job.client_company_name?.trim()
            ? job.client_company_name.trim()
            : null;
      pendingRecruiterNamesRef.current = pendingRecruiterNamesFromJob(job);
      {
        const hydrated = buildDraftFromJobFullJob(job);
        pendingAdditionalUserNamesRef.current =
          hydrated.additional_users.length > 0
            ? hydrated.additional_users
            : null;
        setDraft((d) => ({
          ...d,
          ...hydrated,
          additional_users: [],
        }));
      }
      setCreatedJobId(job.job_id);
      setExistingJobIdFromLoad(job.job_id);
      setStagesInitialHydration(buildStagesHydrationFromApi(stages ?? []));
      setTab("description");
      navigate("/jobs", { replace: true, state: { jobFullEdit: full } });
      return;
    }
    const p = state?.jobDescriptionPrefill;
    if (!p || !jobDescriptionPrefillHasValues(p)) return;
    navigate("/jobs", { replace: true, state: { jobDescriptionPrefill: p } });
  }, [embedded, initialJobFull, initialPrefill, location.state, navigate]);

  useEffect(() => {
    // Prefetch dropdown data on page load so user doesn't wait on click.
    void fetchCompanies();
    void fetchRecruiters();
  }, [fetchCompanies, fetchRecruiters]);

  useEffect(() => {
    const name = pendingCompanyNameRef.current;
    if (!name || companies.length === 0) return;
    const match = companies.find(
      (c) => c.company_name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (match) {
      setDraft((d) => ({
        ...d,
        client_company_id: String(match.company_id),
      }));
      pendingCompanyNameRef.current = null;
    }
  }, [companies]);

  useEffect(() => {
    const names = pendingRecruiterNamesRef.current;
    if (!names?.length || recruiters.length === 0) return;
    const resolved = resolveRecruiterIdsByNames(names, recruiters);
    if (resolved.length > 0) {
      setDraft((d) => ({ ...d, recruiter_ids: resolved }));
      pendingRecruiterNamesRef.current = null;
    }
  }, [recruiters]);

  useEffect(() => {
    const names = pendingAdditionalUserNamesRef.current;
    if (!names?.length || recruiters.length === 0) return;
    const resolved = resolveRecruiterIdsByNames(names, recruiters);
    // Keep unmatched free-text entries so existing values still display.
    const unresolved = names.filter(
      (name) =>
        !recruiters.some(
          (r) => r.name.trim().toLowerCase() === name.toLowerCase(),
        ),
    );
    setDraft((d) => ({
      ...d,
      additional_users: [...resolved, ...unresolved],
    }));
    pendingAdditionalUserNamesRef.current = null;
  }, [recruiters]);

  useEffect(() => {
    if (!prefillPayload?.client_company_name?.trim()) return;
    void fetchCompanies();
  }, [prefillPayload, fetchCompanies]);

  useEffect(() => {
    if (!prefillPayload) return;
    const seededIds = collectOpenaiCostingIds(prefillPayload.openai_costing_ids);
    if (seededIds.length > 0) {
      setOpenaiCostingIds(seededIds);
    }
    setDraft((d) => ({
      ...d,
      ...applyJobDescriptionPrefill(
        {
          job_ad_title: d.job_ad_title,
          job_description: d.job_description,
          selected_location_codes: d.selected_location_codes,
          salary_country: d.salary_country,
          salary_min: d.salary_min,
          salary_max: d.salary_max,
          openings: d.openings,
          client_company_id: d.client_company_id,
          notes: d.notes,
          priority: d.priority,
          remote_status: d.remote_status,
        },
        prefillPayload,
        companies,
      ),
    }));
    const needCo = Boolean(prefillPayload.client_company_name?.trim());
    if (!needCo || companies.length > 0) {
      setPrefillPayload(null);
    }
  }, [prefillPayload, companies]);

  useEffect(() => {
    const normalizedPriority =
      !draft.priority || draft.priority === "none" ? "medium" : draft.priority;
    const normalizedSeniority =
      !draft.seniority_level || draft.seniority_level === "none"
        ? "mid"
        : draft.seniority_level;
    if (
      normalizedPriority !== draft.priority ||
      normalizedSeniority !== draft.seniority_level
    ) {
      setDraft((d) => ({
        ...d,
        priority: normalizedPriority,
        seniority_level: normalizedSeniority,
      }));
    }
  }, [draft.priority, draft.seniority_level]);

  const selectedCompany = companies.find(
    (c) => String(c.company_id) === draft.client_company_id,
  );
  const toggleRecruiterSelection = useCallback((recruiterId: string) => {
    setDraft((d) => {
      const id = String(recruiterId);
      const next = d.recruiter_ids.includes(id)
        ? d.recruiter_ids.filter((x) => x !== id)
        : [...d.recruiter_ids, id];
      return { ...d, recruiter_ids: next };
    });
  }, []);

  const toggleAdditionalUserSelection = useCallback((recruiterId: string) => {
    setDraft((d) => {
      const id = String(recruiterId);
      const next = d.additional_users.includes(id)
        ? d.additional_users.filter((x) => x !== id)
        : [...d.additional_users, id];
      return { ...d, additional_users: next };
    });
  }, []);

  const fieldErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (!draft.job_ad_title?.trim())
      errs.job_ad_title = "Job ad title is required";
    if (!draft.job_description?.trim())
      errs.job_description = "Job description is required";
    const tags = draft.job_tags.trim()
      ? draft.job_tags
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    if (tags.length === 0) errs.job_tags = "At least one job tag is required";
    const dept =
      draft.department === "custom"
        ? draft.department_custom
        : draft.department;
    if (!dept?.trim()) errs.department = "Department is required";
    if (!draft.selected_location_codes?.length)
      errs.locations = "Location is required";
    if (!draft.openings?.trim() || (parseUserInteger(draft.openings) ?? 0) < 1)
      errs.openings = "Number of openings must be at least 1";
    if (!draft.salary_country?.trim())
      errs.salary_country = "Salary country is required";
    if (!draft.salary_min?.trim()) errs.salary_min = "Salary min is required";
    else {
      const amountError = getSalaryAmountError(draft.salary_min);
      if (amountError) errs.salary_min = amountError;
    }
    if (!draft.salary_max?.trim()) errs.salary_max = "Salary max is required";
    else {
      const amountError = getSalaryAmountError(draft.salary_max);
      if (amountError) errs.salary_max = amountError;
    }
    if (!errs.salary_min && !errs.salary_max) {
      const salaryRangeError = getSalaryRangeError(
        draft.salary_min ?? "",
        draft.salary_max ?? "",
      );
      if (salaryRangeError) errs.salary_max = salaryRangeError;
    }
    if (!draft.priority?.trim() || draft.priority === "none")
      errs.priority = "Priority is required";
    if (!draft.seniority_level?.trim() || draft.seniority_level === "none")
      errs.seniority_level = "Seniority level is required";
    if (draft.recruiter_ids.length === 0)
      errs.recruiter_ids = "At least one recruiter is required";
    if (!draft.client_company_id?.trim())
      errs.client_company_id = "Client company is required";
    if (
      !draft.sourcing_candidates?.trim() ||
      (parseUserInteger(draft.sourcing_candidates) ?? 0) < 1
    ) {
      errs.sourcing_candidates = "Candidates must be at least 1";
    }
    return errs;
  }, [draft]);

  const validationErrors = useMemo(
    () => Object.values(fieldErrors),
    [fieldErrors],
  );

  const canProceed = validationErrors.length === 0;
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdJobId, setCreatedJobId] = useState<string | number | null>(
    null,
  );
  const [savingStages, setSavingStages] = useState(false);
  const [stagesSaveError, setStagesSaveError] = useState<string | null>(null);
  const [linkedInBatchSuccessOpen, setLinkedInBatchSuccessOpen] =
    useState(false);
  const [pendingNavigationState, setPendingNavigationState] =
    useState<KanbanJobLocationState | null>(null);
  const closeLinkedInBatchSuccessModal = useCallback(() => {
    setLinkedInBatchSuccessOpen(false);
    if (pendingNavigationState) {
      navigate("/candidates", { state: pendingNavigationState });
      setPendingNavigationState(null);
    }
  }, [navigate, pendingNavigationState]);
  const stagesTabRef = useRef<{
    save: () => Promise<void>;
    getSnapshot: () => StagesSnapshot;
  } | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusUpdateError, setStatusUpdateError] = useState<string | null>(null);

  const handleJobStatusChange = useCallback(
    async (nextStatusRaw: string) => {
      const nextStatus = normalizeJobStatus(nextStatusRaw);
      if (existingJobIdFromLoad == null) {
        setDraft((prev) => {
          if (prev.job_status === nextStatus) return prev;
          return { ...prev, job_status: nextStatus };
        });
        return;
      }
      setStatusUpdateError(null);
      setStatusUpdating(true);
      try {
        await apiJson(`/jobs/${existingJobIdFromLoad}/status`, {
          method: "PATCH",
          // API/DB store "close"; the UI vocabulary is "closed".
          body: JSON.stringify({
            job_status: nextStatus === "closed" ? "close" : nextStatus,
          }),
        });
        setDraft((prev) => ({ ...prev, job_status: nextStatus }));
      } catch (err: any) {
        setStatusUpdateError(err?.message ?? "Failed to update job status");
      } finally {
        setStatusUpdating(false);
      }
    },
    [existingJobIdFromLoad],
  );

  const handleNext = useCallback(async () => {
    if (!canProceed) {
      setShowValidationErrors(true);
      setCreateError(null);
      return;
    }
    setShowValidationErrors(false);
    if (existingJobIdFromLoad != null) {
      setCreateError(null);
      setTab("stages");
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const locationCountries = deriveCountryNamesFromStateCodes(
        draft.selected_location_codes,
      );
      const clientName = selectedCompany?.company_name ?? "";
      const companyId = selectedCompany?.company_id;
      const additionalUsers = draft.additional_users
        .map((id) => {
          const match = recruiters.find((r) => String(r.recruiter_id) === id);
          return match?.name?.trim() || id.trim();
        })
        .filter(Boolean);

      const salaryCountry = draft.salary_country
        ? (getCountryCode(draft.salary_country) ?? draft.salary_country)
        : undefined;
      const departmentValue =
        draft.department === "custom"
          ? draft.department_custom
          : draft.department;
      const tags = draft.job_tags.trim()
        ? draft.job_tags
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const locationIdsList = buildLocationIdsListPayload(
        draft.selected_location_codes,
      );

      const payload = {
        job_ad_title: draft.job_ad_title || undefined,
        job_description: draft.job_description || undefined,
        location_country:
          locationCountries.length > 0 ? locationCountries : undefined,
        ...(locationIdsList ? { location_ids_list: locationIdsList } : {}),
        openings: parseUserInteger(draft.openings) ?? undefined,
        remote_status:
          draft.remote_status === "no_remote"
            ? "no_remote"
            : draft.remote_status,
        salary_min: parseUserNumber(draft.salary_min) ?? undefined,
        salary_max: parseUserNumber(draft.salary_max) ?? undefined,
        priority: draft.priority === "none" ? undefined : draft.priority,
        seniority_level:
          draft.seniority_level === "none" ? undefined : draft.seniority_level,
        recruiter_ids: parseRecruiterIdsForApi(draft.recruiter_ids),
        additional_users: additionalUsers,
        audience_type: draft.audience_type || undefined,
        agent_candidates_count: (() => {
          const n = parseUserInteger(draft.sourcing_candidates);
          return n != null && n >= 1 ? n : undefined;
        })(),
        client_company_name: clientName,
        company_id: companyId,
        notes: draft.notes || undefined,
        created_by_auth_user_id: user?.id ?? null,
        created_by_type: createdByTypeForApi,
        tags,
        salary_country: salaryCountry,
        department: departmentValue || undefined,
        ...(openaiCostingIds.length > 0
          ? { openai_costing_ids: openaiCostingIds }
          : {}),
      };

      const res = await apiJson<{ job_id?: string | number }>("/jobs", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setCreatedJobId(res?.job_id ?? null);
      setTab("stages");
    } catch (err: any) {
      setCreateError(err?.message ?? "Failed to create job");
    } finally {
      setCreating(false);
    }
  }, [
    draft,
    createdByTypeForApi,
    selectedCompany,
    user?.id,
    canProceed,
    validationErrors,
    existingJobIdFromLoad,
    openaiCostingIds,
    recruiters,
  ]);

  const handleUpdate = useCallback(
    async (includeStages: boolean) => {
      if (!canProceed) {
        setShowValidationErrors(true);
        setUpdateError(null);
        return;
      }
      setShowValidationErrors(false);
      if (existingJobIdFromLoad == null) return;
      setUpdateError(null);
      setUpdating(true);
      try {
        const locationCountries = deriveCountryNamesFromStateCodes(
          draft.selected_location_codes,
        );
        const clientName = selectedCompany?.company_name ?? "";
        const companyId = selectedCompany?.company_id;
        const additionalUsers = draft.additional_users
          .map((id) => {
            const match = recruiters.find((r) => String(r.recruiter_id) === id);
            return match?.name?.trim() || id.trim();
          })
          .filter(Boolean);
        const salaryCountry = draft.salary_country
          ? (getCountryCode(draft.salary_country) ?? draft.salary_country)
          : undefined;
        const departmentValue =
          draft.department === "custom"
            ? draft.department_custom
            : draft.department;
        const tags = draft.job_tags.trim()
          ? draft.job_tags
              .split(/[,;]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

        const stagesSnapshot = includeStages
          ? (stagesTabRef.current?.getSnapshot() ?? null)
          : null;
        const locationIdsList = buildLocationIdsListPayload(
          draft.selected_location_codes,
        );

        const payload = {
          job_ad_title: draft.job_ad_title || undefined,
          job_description: draft.job_description || undefined,
          location_countries:
            locationCountries.length > 0 ? locationCountries : undefined,
          ...(locationIdsList ? { location_ids_list: locationIdsList } : {}),
          openings: parseUserInteger(draft.openings) ?? undefined,
          remote_status: draft.remote_status,
          salary_min: parseUserNumber(draft.salary_min) ?? undefined,
          salary_max: parseUserNumber(draft.salary_max) ?? undefined,
          priority: draft.priority === "none" ? undefined : draft.priority,
          seniority_level:
            draft.seniority_level === "none"
              ? undefined
              : draft.seniority_level,
          recruiter_ids: parseRecruiterIdsForApi(draft.recruiter_ids),
          additional_users: additionalUsers,
          audience_type: draft.audience_type || undefined,
          agent_candidates_count: (() => {
            const n = parseUserInteger(draft.sourcing_candidates);
            return n != null && n >= 1 ? n : undefined;
          })(),
          client_company_name: clientName,
          company_id: companyId,
          notes: draft.notes || undefined,
          created_by_auth_user_id: user?.id ?? null,
          created_by_type: createdByTypeForApi,
          tags,
          salary_country: salaryCountry,
          department: departmentValue || undefined,
          ...(stagesSnapshot ? { stages: stagesSnapshot.stages } : {}),
        };

        const url = `/jobs/${existingJobIdFromLoad}/definition?stages=${includeStages}`;
        await apiJson(url, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } catch (err: any) {
        setUpdateError(err?.message ?? "Failed to update job");
        throw err;
      } finally {
        setUpdating(false);
      }
    },
    [
      draft,
      createdByTypeForApi,
      selectedCompany,
      user?.id,
      canProceed,
      validationErrors,
      existingJobIdFromLoad,
      recruiters,
    ],
  );

  const startLinkedInSourcingForJob = useCallback(
    async (jobId: string | number) => {
      if (!user?.id) {
        throw new Error("You must be signed in to start LinkedIn sourcing.");
      }
      const parsedJobId = Number(jobId);
      const parsedMaxCandidates = parseUserInteger(draft.sourcing_candidates);
      if (!Number.isFinite(parsedJobId) || parsedJobId <= 0) {
        throw new Error("Invalid job id for sourcing");
      }
      if (parsedMaxCandidates == null || parsedMaxCandidates < 1) {
        throw new Error("Candidates must be at least 1");
      }
      const selectedLocation =
        buildLocationIdsListPayload(draft.selected_location_codes) ?? [];
      const payload: StartLinkedInSourcingPayload = {
        job_id: parsedJobId,
        max_candidates: parsedMaxCandidates,
        user_uuid: user.id,
        selected_location: selectedLocation,
      };
      await apiJson<unknown>("/sourcing/jobs/start/queue", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    [draft.selected_location_codes, draft.sourcing_candidates, user?.id],
  );

  /** Manual create: create an empty LinkedIn job batch instead of starting sourcing. */
  const createLinkedInJobBatchManually = useCallback(async () => {
    if (!user?.id) {
      throw new Error("You must be signed in to create a LinkedIn job batch.");
    }
    const jobBatchName = draft.job_ad_title.trim();
    if (!jobBatchName) {
      throw new Error("Job ad title is required to create a LinkedIn job batch.");
    }
    const parsedMaxCandidates = parseUserInteger(draft.sourcing_candidates);
    if (parsedMaxCandidates == null || parsedMaxCandidates < 1) {
      throw new Error("Candidates must be at least 1");
    }
    const salaryMax = parseUserNumber(draft.salary_max);
    const salaryMin = parseUserNumber(draft.salary_min);
    const expectedSalary =
      salaryMax != null
        ? Math.round(salaryMax)
        : salaryMin != null
          ? Math.round(salaryMin)
          : 0;
    const selectedLocation =
      buildLocationIdsListPayload(draft.selected_location_codes) ?? [];
    const payload: CreateLinkedInJobBatchPayload = {
      user_id: user.id,
      job_batch_name: jobBatchName,
      job_description: draft.job_description ?? "",
      target_candidates: parsedMaxCandidates,
      expected_salary: expectedSalary,
      calendly_link: "",
      core_skills: [],
      msg_template: "",
      keywords: "",
      selected_location: selectedLocation,
    };
    await apiJson<unknown>("/linkedin-agent/create-job-batch", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const reportPayload: LinkedInScrapeJobReportPayload = {
      user_id: user.id,
      job_title: jobBatchName,
      reason: "Cookies Expired",
    };
    await apiJson<unknown>("/linkedin-agent/scrape-job/report", {
      method: "POST",
      body: JSON.stringify(reportPayload),
    });
  }, [
    draft.job_ad_title,
    draft.job_description,
    draft.salary_max,
    draft.salary_min,
    draft.selected_location_codes,
    draft.sourcing_candidates,
    user?.id,
  ]);

  const handleSaveNewJobStages = useCallback(async (options?: { showSuccessModal?: boolean }) => {
    const showSuccessModal = options?.showSuccessModal !== false;
    await stagesTabRef.current?.save();
    if (createdJobId == null) {
      setTab("description");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (skipLinkedInSourcing) {
      await createLinkedInJobBatchManually();
    } else {
      await startLinkedInSourcingForJob(createdJobId);
    }
    const kanbanState: KanbanJobLocationState = {
      kanbanJob: {
        job_id: String(createdJobId),
        job_title: draft.job_ad_title.trim() || "Job",
        client: selectedCompany?.company_name ?? "",
        job_description: draft.job_description ?? "",
      },
    };
    if (showSuccessModal) {
      setPendingNavigationState(kanbanState);
      if (skipLinkedInSourcing) {
        if (onRequestClose) onRequestClose();
        navigate("/candidates", { state: kanbanState });
        return;
      }
      setLinkedInBatchSuccessOpen(true);
    }
  }, [
    createLinkedInJobBatchManually,
    createdJobId,
    draft.job_ad_title,
    draft.job_description,
    navigate,
    onRequestClose,
    selectedCompany?.company_name,
    skipLinkedInSourcing,
    startLinkedInSourcingForJob,
  ]);

  return (
    <div className={cn(embedded ? "h-[90vh]" : "mx-auto max-w-7xl")}>
      <Card
        className={cn(
          "overflow-hidden rounded-3xl border-[var(--border)] shadow-md backdrop-blur-none",
          embedded && "job-editor--embedded flex h-full flex-col",
        )}
      >
        <CardHeader
          className={cn(
            embedded
              ? "app-modal__header"
              : "border-b border-[var(--border)] bg-transparent pb-4",
          )}
        >
          <div
            className={cn(
              "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
              embedded && "w-full gap-3 sm:items-center",
            )}
          >
            <div className={cn("min-w-0", embedded && "app-modal__header-lead")}>
              <div
                className={
                  embedded
                    ? "app-modal__title"
                    : "text-base font-semibold text-[var(--text-primary)]"
                }
              >
                {existingJobIdFromLoad != null ? "Edit job" : "Create job"}
              </div>
              <div
                className={
                  embedded ? "app-modal__description" : "text-sm text-[var(--text-muted)]"
                }
              >
                {existingJobIdFromLoad != null
                  ? "Update the job ad and hiring stages."
                  : "Write a strong job ad, then configure stages."}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
              {existingJobIdFromLoad != null ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Status
                  </span>
                  <Select
                    value={draft.job_status}
                    onChange={(e) => void handleJobStatusChange(e.target.value)}
                    disabled={statusUpdating}
                    className="h-8 min-w-[112px] rounded-full text-xs font-semibold"
                  >
                    {JOB_STATUS_OPTIONS.map((statusOption) => (
                      <option key={statusOption} value={statusOption}>
                        {titleCaseJobStatus(statusOption)}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              <div
                className="segmented-control"
                role="tablist"
                aria-label="Job editor section"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "description"}
                  data-active={tab === "description"}
                  onClick={() => {
                    setTab("description");
                    setStagesSaveError(null);
                  }}
                  className="segmented-control__item"
                >
                  <FileText className="segmented-control__item-icon" aria-hidden />
                  <span>Job Description</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "stages"}
                  data-active={tab === "stages"}
                  onClick={() => {
                    setTab("stages");
                    setStagesSaveError(null);
                  }}
                  className="segmented-control__item"
                >
                  <Layers2 className="segmented-control__item-icon" aria-hidden />
                  <span>Stages</span>
                </button>
              </div>
              {embedded ? (
                <button
                  type="button"
                  onClick={closePage}
                  aria-label="Close"
                  title="Close"
                  className="app-modal__close"
                >
                  <X className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.25} />
                </button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent
          className={cn(
            "pt-0",
            embedded && "min-h-0 flex-1 overflow-y-auto",
          )}
        >
          {tab === "description" ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
              <div className="form-panel flex flex-col gap-5">
                <Field
                  label="Job ad title *"
                  error={
                    showValidationErrors ? fieldErrors.job_ad_title : undefined
                  }
                  right={
                    <div className="flex items-center gap-2">
                      <AIGenerateButton
                        type="title"
                        value={draft.job_ad_title}
                        onChange={(v) =>
                          setDraft({ ...draft, job_ad_title: v })
                        }
                        placeholder="Give your job ad a title"
                        onOpenaiCostingId={registerOpenaiCostingId}
                      />
                    </div>
                  }
                >
                  <Input
                    placeholder="Give your job ad a title"
                    value={draft.job_ad_title}
                    onChange={(e) =>
                      setDraft({ ...draft, job_ad_title: e.target.value })
                    }
                  />
                </Field>

                <Field
                  label="Job Description *"
                  error={
                    showValidationErrors
                      ? fieldErrors.job_description
                      : undefined
                  }
                  right={
                    <div className="flex items-center gap-2">
                      <AIGenerateButton
                        type="description"
                        value={draft.job_description}
                        titleContext={draft.job_ad_title}
                        onChange={(v) =>
                          setDraft({ ...draft, job_description: v })
                        }
                        placeholder="Describe the role..."
                        onOpenaiCostingId={registerOpenaiCostingId}
                      />
                    </div>
                  }
                >
                  <div className="form-rich-editor overflow-hidden">
                    <RichTextEditor
                      placeholder="Describe the role, responsibilities, and requirements..."
                      value={draft.job_description}
                      onChange={(value) =>
                        setDraft({ ...draft, job_description: value })
                      }
                    />
                  </div>
                </Field>

                <Field
                  label="Job tags *"
                  error={
                    showValidationErrors ? fieldErrors.job_tags : undefined
                  }
                  right={
                    <AIGenerateButton
                      type="tags"
                      value={draft.job_tags}
                      onChange={(v) => setDraft({ ...draft, job_tags: v })}
                      placeholder="e.g. urgent, remote, senior"
                      onOpenaiCostingId={registerOpenaiCostingId}
                    />
                  }
                >
                  <TagChipInput
                    value={draft.job_tags}
                    onChange={(v) => setDraft({ ...draft, job_tags: v })}
                    placeholder="Type and press Enter to add"
                  />
                </Field>

                <Field
                  label="Department *"
                  error={
                    showValidationErrors ? fieldErrors.department : undefined
                  }
                >
                  <div className="space-y-2">
                    <Select
                      value={
                        draft.department === "custom"
                          ? "custom"
                          : draft.department
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraft({ ...draft, department: v });
                      }}
                    >
                      <option value="">Select department</option>
                      <option value="engineering">Engineering</option>
                      <option value="product">Product</option>
                      <option value="design">Design</option>
                      <option value="marketing">Marketing</option>
                      <option value="sales">Sales</option>
                      <option value="hr">HR</option>
                      <option value="finance">Finance</option>
                      <option value="operations">Operations</option>
                      <option value="custom">Custom</option>
                    </Select>
                    {draft.department === "custom" && (
                      <Input
                        placeholder="Enter custom department"
                        value={draft.department_custom}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            department_custom: e.target.value,
                          })
                        }
                      />
                    )}
                  </div>
                </Field>

                <Field
                  label="Search Locations *"
                  error={
                    showValidationErrors ? fieldErrors.locations : undefined
                  }
                >
                  <LocationSelector
                    value={draft.selected_location_codes}
                    onChange={(codes) =>
                      setDraft({ ...draft, selected_location_codes: codes })
                    }
                    error={
                      showValidationErrors ? fieldErrors.locations : undefined
                    }
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                    Click to open the location picker and choose countries or
                    states for this job.
                  </p>
                </Field>

                <Field label="Remote status *" hint>
                  <Select
                    value={draft.remote_status}
                    onChange={(e) =>
                      setDraft({ ...draft, remote_status: e.target.value })
                    }
                  >
                    <option value="no_remote">No remote work</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Fully remote</option>
                  </Select>
                </Field>

                <Field
                  label="Number of Openings *"
                  error={
                    showValidationErrors ? fieldErrors.openings : undefined
                  }
                >
                  <Input
                    type="number"
                    min={1}
                    placeholder="1"
                    value={draft.openings}
                    onChange={(e) => {
                      const v = e.target.value;
                      const n = parseInt(v, 10);
                      if (v === "" || (!isNaN(n) && n >= 1))
                        setDraft({ ...draft, openings: v });
                    }}
                  />
                </Field>

                <Field
                  label="Currency *"
                  error={
                    showValidationErrors
                      ? fieldErrors.salary_country ||
                        fieldErrors.salary_min ||
                        fieldErrors.salary_max
                      : undefined
                  }
                >
                  <div className="w-full min-w-0">
                    <div className="flex w-full min-w-0 flex-col gap-2.5 sm:flex-row sm:items-stretch sm:gap-3">
                      <div
                        className={cn(
                          "form-surface flex h-10 shrink-0 items-center justify-between px-3 text-sm font-medium text-[var(--text-primary)]",
                          "w-full max-w-[10rem] sm:w-[8.125rem] sm:max-w-[8.125rem]",
                        )}
                      >
                        <span>US</span>
                        <span className="text-xs text-[var(--text-muted)]">USD</span>
                      </div>

                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-x-2 sm:gap-y-0">
                        <div className="form-surface flex min-h-10 w-full min-w-0 overflow-hidden">
                          <span
                            className="form-surface-muted flex h-10 w-9 shrink-0 items-center justify-center border-r text-xs font-medium"
                            title={
                              currency?.code
                                ? `${currency.code} (${currency.symbol})`
                                : undefined
                            }
                          >
                            {currency?.symbol ?? "—"}
                          </span>
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            placeholder="Min"
                            aria-label="Minimum salary"
                            value={draft.salary_min}
                            onChange={(e) =>
                              setDraft({ ...draft, salary_min: e.target.value })
                            }
                            className="h-10 min-h-10 min-w-0 flex-1 rounded-none border-0 py-1 text-sm shadow-none focus:ring-0"
                          />
                        </div>
                        <span
                          className="hidden shrink-0 select-none self-center text-xs text-[var(--text-muted)] sm:inline"
                          aria-hidden
                        >
                          –
                        </span>
                        <div className="form-surface flex min-h-10 w-full min-w-0 overflow-hidden">
                          <span
                            className="form-surface-muted flex h-10 w-9 shrink-0 items-center justify-center border-r text-xs font-medium"
                            title={
                              currency?.code
                                ? `${currency.code} (${currency.symbol})`
                                : undefined
                            }
                          >
                            {currency?.symbol ?? "—"}
                          </span>
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            placeholder="Max"
                            aria-label="Maximum salary"
                            value={draft.salary_max}
                            onChange={(e) =>
                              setDraft({ ...draft, salary_max: e.target.value })
                            }
                            className="h-10 min-h-10 min-w-0 flex-1 rounded-none border-0 py-1 text-sm shadow-none focus:ring-0"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </Field>
              </div>

              <div className="form-panel flex flex-col gap-5 lg:min-h-0">
                <Field label="Audience Type *">
                  <Select
                    value={draft.audience_type}
                    onChange={(e) =>
                      setDraft({ ...draft, audience_type: e.target.value })
                    }
                  >
                    <option value="internal">Internal</option>
                    <option value="external">External</option>
                    <option value="both">Both</option>
                  </Select>
                </Field>

                <Field
                  label="Priority *"
                  error={
                    showValidationErrors ? fieldErrors.priority : undefined
                  }
                >
                  <Select
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft({ ...draft, priority: e.target.value })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </Select>
                </Field>

                <Field
                  label="Seniority Level *"
                  error={
                    showValidationErrors
                      ? fieldErrors.seniority_level
                      : undefined
                  }
                >
                  <Select
                    value={draft.seniority_level}
                    onChange={(e) =>
                      setDraft({ ...draft, seniority_level: e.target.value })
                    }
                  >
                    <option value="junior">Junior</option>
                    <option value="mid">Mid</option>
                    <option value="senior">Senior</option>
                  </Select>
                </Field>

                <Field
                  label="Recruiters *"
                  error={
                    showValidationErrors ? fieldErrors.recruiter_ids : undefined
                  }
                >
                  <RecruitersMultiSelect
                    placeholder="Select recruiters"
                    value={draft.recruiter_ids}
                    options={recruiters.map((r) => ({
                      id: String(r.recruiter_id),
                      label: r.name,
                    }))}
                    loading={recruitersLoading}
                    error={recruitersError}
                    onToggle={toggleRecruiterSelection}
                  />
                </Field>

                <Field label="Additional users">
                  <RecruitersMultiSelect
                    placeholder="Select additional users"
                    loadingLabel="Loading users…"
                    emptyLabel="No users available"
                    value={draft.additional_users}
                    options={[
                      ...recruiters.map((r) => ({
                        id: String(r.recruiter_id),
                        label: r.name,
                      })),
                      ...draft.additional_users
                        .filter(
                          (id) =>
                            !recruiters.some(
                              (r) => String(r.recruiter_id) === id,
                            ),
                        )
                        .map((id) => ({ id, label: id })),
                    ]}
                    loading={recruitersLoading}
                    error={recruitersError}
                    onToggle={toggleAdditionalUserSelection}
                  />
                </Field>

                <Field
                  label="Client *"
                  error={
                    showValidationErrors
                      ? fieldErrors.client_company_id
                      : undefined
                  }
                >
                  <ApiDropdown
                    placeholder="Select client company"
                    value={draft.client_company_id}
                    displayLabel={selectedCompany?.company_name}
                    options={companies.map((c) => ({
                      id: String(c.company_id),
                      label: c.company_name,
                    }))}
                    loading={companiesLoading}
                    error={companiesError}
                    onOpen={() => {}}
                    onSelect={(id) =>
                      setDraft({ ...draft, client_company_id: id })
                    }
                  />
                </Field>

                <Field
                  label="Candidates *"
                  error={
                    showValidationErrors
                      ? fieldErrors.sourcing_candidates
                      : undefined
                  }
                >
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="20"
                    value={draft.sourcing_candidates}
                    onChange={(e) =>
                      setDraft({ ...draft, sourcing_candidates: e.target.value })
                    }
                  />
                </Field>

                <div className="flex min-h-[140px] flex-1 flex-col">
                  <Field label="Notes">
                    <Textarea
                      rows={8}
                      placeholder="Internal notes..."
                      value={draft.notes}
                      onChange={(e) =>
                        setDraft({ ...draft, notes: e.target.value })
                      }
                      className="min-h-[140px] resize-y"
                    />
                  </Field>
                </div>
              </div>
            </div>
          ) : (
            <StagesTab
              ref={stagesTabRef}
              jobId={createdJobId}
              jobTitle={
                draft.job_ad_title || "Senior AI-Native Full-Stack Engineer"
              }
              createdById={user?.id ?? null}
              createdByType={createdByTypeForApi}
              initialHydration={stagesInitialHydration}
            />
          )}

          {createError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {createError}
            </div>
          ) : null}
          {statusUpdateError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {statusUpdateError}
            </div>
          ) : null}
          {updateError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {updateError}
            </div>
          ) : null}
          {stagesSaveError ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {stagesSaveError}
            </div>
          ) : null}
        </CardContent>
        <Modal
          open={linkedInBatchSuccessOpen}
          title="LinkedIn Sourcing Batch Initiated"
          description="Job setup is complete. Candidate sourcing has started successfully and will continue in the background."
          onClose={closeLinkedInBatchSuccessModal}
          contentClassName="max-w-md"
          surface="form"
          footer={
            <ModalFooter>
              <Button type="button" onClick={closeLinkedInBatchSuccessModal}>
                Go to candidates
              </Button>
            </ModalFooter>
          }
        >
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-full bg-emerald-500/20 p-1.5 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-emerald-300">
                  Batch started successfully
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Fetching up to {draft.sourcing_candidates.trim() || "—"}{" "}
                  candidates from LinkedIn for this job. Review them on the
                  candidates page.
                </p>
              </div>
            </div>
          </div>
        </Modal>
        <div className="app-modal__footer">
          {tab === "stages" ? (
            <Button
              variant="secondary"
              onClick={closePage}
              disabled={savingStages || creating || updating}
            >
              Cancel
            </Button>
          ) : null}
          {existingJobIdFromLoad != null ? (
            tab === "description" ? (
              <Button
                onClick={async () => {
                  try {
                    await handleUpdate(false);
                    setTab("stages");
                  } catch {
                    // error already set inside handleUpdate
                  }
                }}
                disabled={updating}
              >
                {updating ? "Updating…" : "Update"}
              </Button>
            ) : (
              <Button
                onClick={async () => {
                  setStagesSaveError(null);
                  setUpdateError(null);
                  setSavingStages(true);
                  try {
                    await handleUpdate(true);
                    closePage();
                  } catch (err: any) {
                    setStagesSaveError(err?.message ?? "Failed to update");
                  } finally {
                    setSavingStages(false);
                  }
                }}
                disabled={savingStages || updating || !canProceed}
              >
                {savingStages || updating ? "Updating…" : "Update"}
              </Button>
            )
          ) : tab === "description" ? (
            <Button onClick={handleNext} disabled={creating}>
              {creating ? "Creating…" : "Next"}
            </Button>
          ) : (
            <Button
              onClick={async () => {
                if (!canProceed) {
                  setShowValidationErrors(true);
                  return;
                }
                setShowValidationErrors(false);
                setStagesSaveError(null);
                setSavingStages(true);
                try {
                  await handleSaveNewJobStages({
                    showSuccessModal: !embedded || !onSaveAndClose,
                  });
                  if (onSaveAndClose) {
                    await onSaveAndClose();
                    if (!skipLinkedInSourcing) {
                      pushToast({
                        title: "Sourcing started",
                        description:
                          "Candidate sourcing has started and will continue in the background.",
                      });
                    }
                    closePage();
                  }
                } catch (err: any) {
                  setStagesSaveError(
                    err?.message ??
                      (skipLinkedInSourcing
                        ? "Failed to save job and create LinkedIn batch"
                        : "Failed to save job and start sourcing"),
                  );
                } finally {
                  setSavingStages(false);
                }
              }}
              disabled={savingStages || !canProceed}
            >
              {savingStages
                ? "Saving…"
                : embedded && onSaveAndClose
                  ? "Save & Close"
                  : "Save"}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function TagChipInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const tags = useMemo(
    () =>
      value.trim()
        ? value
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    [value],
  );
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const updateTags = useCallback(
    (newTags: string[]) => {
      onChange(newTags.join(", "));
    },
    [onChange],
  );

  const addTag = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t) return;
      const next = [...tags, t];
      updateTags(next);
      setInput("");
    },
    [tags, updateTags],
  );

  const removeTag = useCallback(
    (idx: number) => {
      const next = tags.filter((_, i) => i !== idx);
      updateTags(next);
    },
    [tags, updateTags],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addTag(input);
      } else if (e.key === "Backspace" && !input && tags.length > 0) {
        removeTag(tags.length - 1);
      }
    },
    [input, addTag, removeTag, tags.length],
  );

  return (
    <div
      className="form-chip-input"
      onClick={() => inputRef.current?.focus()}
    >
      {tags.map((tag, i) => (
        <span key={`${tag}-${i}`} className="form-chip-input__tag">
          {tag}
          <button
            type="button"
            className="form-chip-input__tag-remove"
            aria-label={`Remove ${tag}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              removeTag(i);
            }}
          >
            <X className="h-3 w-3" strokeWidth={2.25} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={tags.length === 0 ? placeholder : ""}
        className="form-chip-input__field"
      />
    </div>
  );
}

function Field({
  label,
  children,
  right,
  hint,
  error,
}: {
  label: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  hint?: boolean;
  error?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="form-field-label flex items-center gap-1.5">
          {label}
          {hint ? <Info className="h-3.5 w-3.5 text-[var(--text-muted)]" /> : null}
        </div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
      <div
        className={cn(
          "rounded-xl",
          error && "border border-rose-300 bg-rose-50/40 p-2",
        )}
      >
        {children}
      </div>
      {error ? (
        <div className="mt-1 text-xs font-medium text-rose-600">{error}</div>
      ) : null}
    </div>
  );
}

type StageItem = { id: string; name: string; icon: React.ElementType };

const DEFAULT_STAGES: StageItem[] = [
  { id: "1", name: "Inbox", icon: Inbox },
  { id: "2", name: "First Interview", icon: MessageSquare },
  // New id rather than renumbering: these ids are temporary keys until the job is saved.
  { id: "8", name: "Internal Review", icon: ClipboardCheck },
  { id: "3", name: "Client Review", icon: FileCheck },
  { id: "4", name: "Client Interview", icon: Users },
  { id: "5", name: "Reviewing", icon: StickyNote },
  { id: "6", name: "Offered", icon: Award },
  { id: "7", name: "Hired", icon: UserCheck },
];

function isInboxStageName(name: string): boolean {
  return name.trim().toLowerCase() === "inbox";
}

type TriggerType =
  | "send_message"
  | "add_comment"
  | "tag_candidate"
  | "remove_tag"
  | "todo_list"
  | "share_candidate";

const TRIGGERS: Array<{
  id: TriggerType;
  label: string;
  icon: React.ElementType;
}> = [
  { id: "send_message", label: "Send message", icon: Mail },
  { id: "add_comment", label: "Add comment", icon: MessageSquare },
  { id: "tag_candidate", label: "Tag candidate", icon: Tag },
  { id: "remove_tag", label: "Remove tag", icon: X },
];

let nextStageId = 8;

type TriggerInfo = { trigger_name: string; json_data: Record<string, unknown> };
type MessageTemplate = {
  id: string;
  name: string;
  subject: string;
  message: string;
};

const MESSAGE_VARIABLES = [
  { label: "Candidate first name", token: "{{candidate_first_name}}" },
  { label: "Candidate full name", token: "{{candidate_full_name}}" },
  { label: "Job title", token: "{{job_title}}" },
  { label: "Company name", token: "{{company_name}}" },
  { label: "Recruiter name", token: "{{recruiter_name}}" },
  { label: "LinkedIn profile", token: "{{linkedin_profile_url}}" },
] as const;

const SEND_MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "intro_outreach",
    name: "Intro Outreach",
    subject: "Opportunity at {{company_name}} for {{job_title}}",
    message:
      "Hi {{candidate_first_name}},\n\nI hope you are doing well. I came across your profile ({{linkedin_profile_url}}) and thought you could be a strong fit for our {{job_title}} role at {{company_name}}.\n\nIf you are open to a quick conversation, I would love to connect.\n\nBest,\n{{recruiter_name}}",
  },
  {
    id: "interview_invite",
    name: "Interview Invite",
    subject: "Interview invitation: {{job_title}} at {{company_name}}",
    message:
      "Hi {{candidate_full_name}},\n\nThank you for your interest in {{job_title}} at {{company_name}}. We would like to invite you to the next interview step.\n\nPlease share your availability for this week.\n\nRegards,\n{{recruiter_name}}",
  },
  {
    id: "follow_up",
    name: "Follow-up",
    subject: "Following up on {{job_title}} at {{company_name}}",
    message:
      "Hi {{candidate_first_name}},\n\nJust following up on our previous message regarding the {{job_title}} role at {{company_name}}.\n\nLet me know if you are interested and available to discuss.\n\nThanks,\n{{recruiter_name}}",
  },
];

function enforceLockedTokens(nextText: string): string {
  const allowed = new Set<string>(MESSAGE_VARIABLES.map((v) => v.token));
  const variableLike = /\{\{[^{}]*\}?\}?/g;
  return nextText.replace(variableLike, (match) =>
    allowed.has(match) ? match : "",
  );
}

function sanitizeWithCursor(
  nextText: string,
  cursor: number | null,
): { text: string; cursor: number } {
  const safeCursor = Math.max(
    0,
    Math.min(cursor ?? nextText.length, nextText.length),
  );
  const before = nextText.slice(0, safeCursor);
  const after = nextText.slice(safeCursor);
  const sanitizedBefore = enforceLockedTokens(before);
  const sanitizedAfter = enforceLockedTokens(after);
  return {
    text: sanitizedBefore + sanitizedAfter,
    cursor: sanitizedBefore.length,
  };
}

function findTokenRangeAt(
  text: string,
  cursor: number,
): { start: number; end: number } | null {
  for (const { token } of MESSAGE_VARIABLES) {
    let from = 0;
    while (true) {
      const idx = text.indexOf(token, from);
      if (idx === -1) break;
      const start = idx;
      const end = idx + token.length;
      if (cursor > start && cursor < end) return { start, end };
      from = end;
    }
  }
  return null;
}

function removeWholeTokenByAction(
  text: string,
  cursor: number,
  key: "Backspace" | "Delete",
): { text: string; cursor: number } | null {
  for (const { token } of MESSAGE_VARIABLES) {
    // Backspace at token boundary or inside token => remove full token.
    const backspaceStart = Math.max(0, cursor - token.length);
    if (key === "Backspace") {
      if (text.slice(backspaceStart, cursor) === token) {
        return {
          text: text.slice(0, backspaceStart) + text.slice(cursor),
          cursor: backspaceStart,
        };
      }
      const inside = findTokenRangeAt(text, cursor);
      if (inside) {
        return {
          text: text.slice(0, inside.start) + text.slice(inside.end),
          cursor: inside.start,
        };
      }
    }

    // Delete at token boundary or inside token => remove full token.
    if (key === "Delete") {
      if (text.slice(cursor, cursor + token.length) === token) {
        return {
          text: text.slice(0, cursor) + text.slice(cursor + token.length),
          cursor,
        };
      }
      const inside = findTokenRangeAt(text, cursor);
      if (inside) {
        return {
          text: text.slice(0, inside.start) + text.slice(inside.end),
          cursor: inside.start,
        };
      }
    }
  }
  return null;
}

function moveItemInArray<T>(arr: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex) return arr;
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= arr.length ||
    toIndex >= arr.length
  ) {
    return arr;
  }
  const next = [...arr];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

function formatTriggerSummary(info: TriggerInfo): string {
  const raw = info.trigger_name.replace(/_/g, " ");
  const j = info.json_data;
  const sub =
    typeof j.subject === "string" && j.subject.trim()
      ? j.subject.trim()
      : typeof j.comment === "string" && j.comment.trim()
        ? j.comment.trim()
        : typeof j.tag === "string" && j.tag.trim()
          ? j.tag.trim()
          : typeof j.message === "string" && j.message.trim()
            ? j.message.trim()
            : "";
  if (!sub) return raw;
  const oneLine = sub.replace(/\s+/g, " ");
  return oneLine.length > 56
    ? `${raw}: ${oneLine.slice(0, 53)}…`
    : `${raw}: ${oneLine}`;
}

/** Extra lines shown under the trigger title so full payload is visible in the stage card. */
function formatTriggerDetailLines(info: TriggerInfo): string[] {
  const j = info.json_data;
  const lines: string[] = [];
  const push = (label: string, val: string) => {
    const t = val.trim();
    if (t) lines.push(`${label}: ${t}`);
  };

  switch (info.trigger_name) {
    case "send_message":
      if (typeof j.subject === "string" && j.subject.trim())
        push("Subject", j.subject.trim());
      if (typeof j.message === "string" && j.message.trim()) {
        const msg = j.message.trim().replace(/\s+/g, " ");
        push("Message", msg.length > 180 ? `${msg.slice(0, 177)}…` : msg);
      }
      if (typeof j.channel === "string" && j.channel.trim())
        push("Channel", j.channel.trim());
      if (
        typeof (j as any)?.attachment?.filename === "string" &&
        String((j as any).attachment.filename).trim()
      ) {
        push("Attachment", String((j as any).attachment.filename).trim());
      }
      break;
    case "add_comment":
      if (typeof j.comment === "string" && j.comment.trim())
        push("Comment", j.comment.trim());
      break;
    case "tag_candidate":
    case "remove_tag":
      if (typeof j.tag === "string" && j.tag.trim()) push("Tag", j.tag.trim());
      break;
    case "share_candidate":
      if (typeof j.subject === "string" && j.subject.trim())
        push("Subject", j.subject.trim());
      if (typeof j.message === "string" && j.message.trim())
        push("Message", j.message.trim().replace(/\s+/g, " ").slice(0, 200));
      break;
    case "todo_list": {
      const items = j.items;
      if (Array.isArray(items) && items.length)
        push("Items", items.map(String).join("; "));
      break;
    }
    default:
      break;
  }
  return lines;
}

const TRIGGER_TO_API: Record<TriggerType, string> = {
  send_message: "send_message",
  add_comment: "add_comment",
  tag_candidate: "tag_candidate",
  remove_tag: "remove_tag",
  todo_list: "to_do_list",
  share_candidate: "share_candidate",
};

function parseTriggerType(name: string): TriggerType | null {
  return name in TRIGGER_TO_API ? (name as TriggerType) : null;
}

type StagesSnapshot = {
  stages: Array<{
    stage_id?: number;
    stage_name: string;
    sort_order: number;
    visible_to_company: boolean;
    triggers: Array<{
      trigger_name: string;
      json_data: Record<string, unknown>;
    }>;
  }>;
};

const StagesTab = forwardRef<
  { save: () => Promise<void>; getSnapshot: () => StagesSnapshot },
  {
    jobId: string | number | null;
    jobTitle: string;
    createdById: string | null;
    createdByType: ApiCreatedByRole;
    initialHydration?: {
      stages: StageItemHydration[];
      stageTriggers: Record<string, TriggerInfoHydration[]>;
      stageVisibility: Record<string, boolean>;
    } | null;
  }
>(function StagesTab(
  { jobId, jobTitle, createdById, createdByType, initialHydration },
  ref,
) {
  const [stages, setStages] = useState<StageItem[]>(() => {
    if (initialHydration?.stages?.length) {
      return initialHydration.stages.map((s) => ({
        id: s.id,
        name: s.name,
        icon: s.icon,
      }));
    }
    return DEFAULT_STAGES;
  });
  const [stageVisibility, setStageVisibility] = useState<
    Record<string, boolean>
  >(() => {
    const base = initialHydration?.stages?.length
      ? initialHydration.stages.map((s) => s.id)
      : DEFAULT_STAGES.map((s) => s.id);
    const stageNameById = new Map(
      (initialHydration?.stages?.length
        ? initialHydration.stages.map((s) => [s.id, s.name] as const)
        : DEFAULT_STAGES.map((s) => [s.id, s.name] as const)),
    );
    const next: Record<string, boolean> = {};
    for (const id of base) {
      const hydrated = initialHydration?.stageVisibility?.[id];
      if (hydrated !== undefined) {
        next[id] = hydrated;
        continue;
      }
      const name = (stageNameById.get(id) ?? "").trim().toLowerCase();
      next[id] = !(
        name === "inbox" ||
        name === "first interview" ||
        name === "internal review"
      );
    }
    return next;
  });
  const [openTriggerStageId, setOpenTriggerStageId] = useState<string | null>(
    null,
  );
  const [selectedTrigger, setSelectedTrigger] = useState<TriggerType | null>(
    null,
  );
  const [editingTrigger, setEditingTrigger] = useState<{
    stageId: string;
    index: number;
  } | null>(null);
  const [stageTriggers, setStageTriggers] = useState<
    Record<string, TriggerInfo[]>
  >(() => initialHydration?.stageTriggers ?? {});

  useLayoutEffect(() => {
    if (!initialHydration?.stages?.length) return;
    const nums = initialHydration.stages
      .map((s) => parseInt(s.id, 10))
      .filter((n) => !Number.isNaN(n));
    if (nums.length) nextStageId = Math.max(nextStageId, ...nums) + 1;
  }, [initialHydration]);
  const [addStageOpen, setAddStageOpen] = useState(false);
  const [newStageName, setNewStageName] = useState("");
  const [addStageError, setAddStageError] = useState<string | null>(null);
  const [draggingStageIndex, setDraggingStageIndex] = useState<number | null>(
    null,
  );
  const [dragOverStageIndex, setDragOverStageIndex] = useState<number | null>(
    null,
  );
  const stageDragFromRef = useRef<number | null>(null);
  const triggerPanelScrollRef = useRef<HTMLDivElement | null>(null);

  const handleAddStage = () => {
    const name = newStageName.trim();
    if (!name) {
      setAddStageError("Stage name is required");
      return;
    }
    setAddStageError(null);
    const id = String(nextStageId++);
    setStages((prev) => [...prev, { id, name, icon: List }]);
    setStageVisibility((prev) => ({ ...prev, [id]: true }));
    setNewStageName("");
    setAddStageOpen(false);
  };

  const handleDeleteStage = (id: string) => {
    const stage = stages.find((s) => s.id === id);
    if (stage && isInboxStageName(stage.name)) return;
    setStages((prev) => prev.filter((s) => s.id !== id));
    setStageTriggers((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setStageVisibility((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (openTriggerStageId === id) {
      setOpenTriggerStageId(null);
      setSelectedTrigger(null);
      setEditingTrigger(null);
    }
  };

  const handleStageDragStart = useCallback(
    (e: React.DragEvent, index: number) => {
      stageDragFromRef.current = index;
      setDraggingStageIndex(index);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(index));
    },
    [],
  );

  const clearStageDragState = useCallback(() => {
    stageDragFromRef.current = null;
    setDraggingStageIndex(null);
    setDragOverStageIndex(null);
  }, []);

  const handleStageDragEnd = useCallback(() => {
    clearStageDragState();
  }, [clearStageDragState]);

  const handleStageDragOver = useCallback(
    (e: React.DragEvent, index: number) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDragOverStageIndex(index);
    },
    [],
  );

  const handleStageDrop = useCallback(
    (e: React.DragEvent, dropIndex: number) => {
      e.preventDefault();
      const from = stageDragFromRef.current;
      if (from == null || from === dropIndex) {
        clearStageDragState();
        return;
      }
      setStages((prev) => moveItemInArray(prev, from, dropIndex));
      clearStageDragState();
    },
    [clearStageDragState],
  );

  const handleAddTrigger = useCallback(
    (stageId: string, info: TriggerInfo, replaceIndex?: number) => {
      setStageTriggers((prev) => {
        const list = [...(prev[stageId] ?? [])];
        if (
          replaceIndex != null &&
          replaceIndex >= 0 &&
          replaceIndex < list.length
        ) {
          list[replaceIndex] = info;
        } else {
          list.push(info);
        }
        return { ...prev, [stageId]: list };
      });
      setSelectedTrigger(null);
      setEditingTrigger(null);
    },
    [],
  );

  const handleEditTriggerRow = useCallback(
    (stageId: string, index: number) => {
      const info = stageTriggers[stageId]?.[index];
      if (!info) return;
      const tt = parseTriggerType(info.trigger_name);
      if (!tt) return;
      setOpenTriggerStageId(stageId);
      setSelectedTrigger(tt);
      setEditingTrigger({ stageId, index });
    },
    [stageTriggers],
  );

  const handleMoveTrigger = useCallback(
    (stageId: string, index: number, delta: -1 | 1) => {
      setStageTriggers((prev) => {
        const list = [...(prev[stageId] ?? [])];
        const j = index + delta;
        if (j < 0 || j >= list.length) return prev;
        const tmp = list[index];
        list[index] = list[j];
        list[j] = tmp;
        return { ...prev, [stageId]: list };
      });
    },
    [],
  );

  const handleRemoveTrigger = useCallback((stageId: string, index: number) => {
    setStageTriggers((prev) => {
      const list = [...(prev[stageId] ?? [])];
      list.splice(index, 1);
      return { ...prev, [stageId]: list };
    });
    setEditingTrigger((cur) => {
      if (!cur || cur.stageId !== stageId) return cur;
      if (cur.index === index) return null;
      if (cur.index > index) return { ...cur, index: cur.index - 1 };
      return cur;
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      getSnapshot: (): StagesSnapshot => ({
        stages: stages.map((s, i) => {
          const stageId = parseInt(s.id, 10);
          return {
            ...(Number.isNaN(stageId) ? {} : { stage_id: stageId }),
            stage_name: s.name,
            sort_order: i,
            visible_to_company: stageVisibility[s.id] ?? true,
            triggers: (stageTriggers[s.id] ?? []).map((t) => ({
              trigger_name: t.trigger_name,
              json_data: t.json_data,
            })),
          };
        }),
      }),
      save: async () => {
        if (!jobId)
          throw new Error("Save job description first to create stages");
        const stagePayload = {
          stage_info: stages.map((s, i) => ({
            stage_name: s.name,
            sort_order: i,
            visible_to_company: stageVisibility[s.id] ?? true,
          })),
          created_by_id: createdById,
          created_by_type: createdByType,
        };
        const stagesRes = await apiJson<{ stage_ids?: number[] }>(
          `/jobs/${jobId}/stages`,
          { method: "POST", body: JSON.stringify(stagePayload) },
        );
        const stageIds = stagesRes?.stage_ids ?? [];
        for (let i = 0; i < stages.length; i++) {
          const stageId = stageIds[i];
          const triggers = stageTriggers[stages[i].id] ?? [];
          if (stageId != null && triggers.length > 0) {
            await apiJson<{ trigger_ids?: number[] }>(
              `/stages/${stageId}/triggers`,
              {
                method: "POST",
                body: JSON.stringify({ trigger_info: triggers }),
              },
            );
          }
        }
      },
    }),
    [jobId, stages, stageTriggers, createdById, createdByType, stageVisibility],
  );

  return (
    <div className="job-stages-layout">
      <div className="space-y-2 xl:max-h-[min(75vh,calc(100vh-14rem))] xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
        {stages.map((s, stageIndex) => (
          <div
            key={s.id}
            onDragOver={(e) => handleStageDragOver(e, stageIndex)}
            onDrop={(e) => handleStageDrop(e, stageIndex)}
            className={cn(
              "rounded-xl transition",
              dragOverStageIndex === stageIndex &&
                draggingStageIndex !== stageIndex &&
                "ring-2 ring-sky-400 ring-offset-1",
              draggingStageIndex === stageIndex && "opacity-50",
            )}
          >
            <StageCard
              stage={s}
              dragHandleProps={{
                onDragStart: (e) => handleStageDragStart(e, stageIndex),
                onDragEnd: handleStageDragEnd,
              }}
              triggers={stageTriggers[s.id] ?? []}
              isTriggerOpen={openTriggerStageId === s.id}
              visibleToCompany={stageVisibility[s.id] ?? true}
              onToggleVisible={() =>
                setStageVisibility((prev) => ({
                  ...prev,
                  [s.id]: !(prev[s.id] ?? true),
                }))
              }
              onSelectTrigger={() => {
                if (openTriggerStageId === s.id) {
                  setOpenTriggerStageId(null);
                } else {
                  setOpenTriggerStageId(s.id);
                }
                setSelectedTrigger(null);
                setEditingTrigger(null);
              }}
              onEditTriggerRow={(index) => handleEditTriggerRow(s.id, index)}
              canDelete={!isInboxStageName(s.name)}
              onDelete={() => handleDeleteStage(s.id)}
              onMoveTrigger={(index, delta) =>
                handleMoveTrigger(s.id, index, delta)
              }
              onRemoveTrigger={(index) => handleRemoveTrigger(s.id, index)}
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setAddStageOpen(true);
            setNewStageName("");
            setAddStageError(null);
          }}
          className="job-stages-add-btn"
        >
          <Plus className="h-4 w-4" />
          Add stage
        </button>
      </div>

      <Modal
        open={addStageOpen}
        onClose={() => {
          setAddStageOpen(false);
          setAddStageError(null);
        }}
        title="Add stage"
        description="Enter a name for the new stage. Name is required."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAddStageOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAddStage}
              disabled={!newStageName.trim()}
            >
              Add stage
            </Button>
          </>
        }
      >
        <label>
          <div className="mb-1 text-xs font-medium text-[var(--text-secondary)]">
            Stage name *
          </div>
          <Input
            placeholder="e.g. Technical Interview"
            value={newStageName}
            onChange={(e) => {
              setNewStageName(e.target.value);
              setAddStageError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
          />
          {addStageError ? (
            <div className="mt-1 text-xs font-medium text-rose-600">
              {addStageError}
            </div>
          ) : null}
        </label>
      </Modal>

      {openTriggerStageId ? (
        <div
          ref={triggerPanelScrollRef}
          className="job-stages-trigger-panel xl:max-h-[min(75vh,calc(100vh-14rem))] xl:overflow-y-auto xl:overscroll-contain"
        >
          <div className="job-stages-trigger-panel__title">
            Select trigger
          </div>
          <div className="shrink-0 space-y-1">
            {TRIGGERS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (selectedTrigger === t.id) {
                      setSelectedTrigger(null);
                      setEditingTrigger(null);
                    } else {
                      setSelectedTrigger(t.id);
                      setEditingTrigger(null);
                    }
                  }}
                  className={cn(
                    "job-stages-trigger-item",
                    selectedTrigger === t.id && "job-stages-trigger-item--active",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {selectedTrigger && openTriggerStageId ? (
            <TriggerConfig
              type={selectedTrigger}
              jobTitle={jobTitle}
              jobId={jobId}
              initialInfo={
                editingTrigger != null &&
                editingTrigger.stageId === openTriggerStageId
                  ? (stageTriggers[openTriggerStageId]?.[
                      editingTrigger.index
                    ] ?? null)
                  : null
              }
              isEditing={
                editingTrigger != null &&
                editingTrigger.stageId === openTriggerStageId
              }
              onCancel={() => {
                setSelectedTrigger(null);
                setEditingTrigger(null);
              }}
              onAdd={(info) => {
                const rep =
                  editingTrigger != null &&
                  editingTrigger.stageId === openTriggerStageId
                    ? editingTrigger.index
                    : undefined;
                handleAddTrigger(openTriggerStageId, info, rep);
              }}
              scrollContainerRef={triggerPanelScrollRef}
            />
          ) : null}
        </div>
      ) : (
        <div className="job-stages-empty xl:max-h-[min(75vh,calc(100vh-14rem))]">
          Click &quot;Select Trigger&quot; on a stage to configure
        </div>
      )}
    </div>
  );
});

function StageCard({
  stage,
  dragHandleProps,
  triggers,
  isTriggerOpen,
  visibleToCompany,
  canDelete = true,
  onToggleVisible,
  onSelectTrigger,
  onEditTriggerRow,
  onDelete,
  onMoveTrigger,
  onRemoveTrigger,
}: {
  stage: StageItem;
  dragHandleProps: {
    onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnd: (e: React.DragEvent<HTMLDivElement>) => void;
  };
  triggers: TriggerInfo[];
  isTriggerOpen: boolean;
  visibleToCompany: boolean;
  canDelete?: boolean;
  onToggleVisible: () => void;
  onSelectTrigger: () => void;
  onEditTriggerRow: (index: number) => void;
  onDelete: () => void;
  onMoveTrigger: (index: number, delta: -1 | 1) => void;
  onRemoveTrigger: (index: number) => void;
}) {
  const Icon = stage.icon;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50">
      <div className="flex flex-nowrap items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
        <div
          draggable
          onDragStart={dragHandleProps.onDragStart}
          onDragEnd={dragHandleProps.onDragEnd}
          className="shrink-0 cursor-grab touch-none rounded p-1.5 text-slate-400 hover:bg-slate-200/80 active:cursor-grabbing"
          title="Drag to reorder"
          aria-label="Drag to reorder stage"
        >
          <GripVertical className="h-5 w-5" />
        </div>
        <Icon className="h-4 w-4 shrink-0 text-slate-600" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-slate-900">{stage.name}</div>
        </div>
        <button
          type="button"
          onClick={onToggleVisible}
          className="shrink-0 inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          title="Add to board"
          aria-label="Add to board"
        >
          <span className="hidden sm:inline">Add to client-view</span>
          <span
            aria-hidden
            className={cn(
              "relative inline-flex h-5 w-9 items-center rounded-full transition",
              visibleToCompany ? "bg-emerald-500" : "bg-slate-300",
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 translate-x-0 rounded-full bg-white shadow transition-transform",
                visibleToCompany ? "translate-x-4" : "translate-x-0.5",
              )}
            />
          </span>
        </button>
        <button
          type="button"
          onClick={onSelectTrigger}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition",
            isTriggerOpen
              ? "border-sky-300 bg-sky-50 text-sky-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
          )}
        >
          Select Trigger
        </button>
        <button
          type="button"
          onClick={canDelete ? onDelete : undefined}
          disabled={!canDelete}
          tabIndex={canDelete ? undefined : -1}
          className={cn(
            "shrink-0 rounded-lg p-1.5",
            canDelete
              ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              : "invisible pointer-events-none",
          )}
          title={canDelete ? "Delete stage" : undefined}
          aria-label={canDelete ? `Delete ${stage.name}` : undefined}
          aria-hidden={!canDelete}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {triggers.length > 0 ? (
        <div className="border-t border-slate-200 bg-white/80 px-3 py-2">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Triggers ({triggers.length})
          </div>
          <ul className="max-h-48 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
            {triggers.map((t, i) => (
              <li
                key={`${stage.id}-tr-${i}-${t.trigger_name}`}
                className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50/90 px-2 py-1.5 text-xs"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 rounded-md text-left outline-none ring-sky-400 transition hover:bg-white/90 focus-visible:ring-2"
                  onClick={() => onEditTriggerRow(i)}
                  title="Edit trigger"
                >
                  <span className="block break-words font-medium text-slate-800">
                    {formatTriggerSummary(t)}
                  </span>
                  {formatTriggerDetailLines(t).map((line, li) => (
                    <span
                      key={li}
                      className="mt-1 block break-words text-[11px] leading-snug text-slate-600"
                    >
                      {line}
                    </span>
                  ))}
                </button>
                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    title="Move up"
                    disabled={i === 0}
                    onClick={() => onMoveTrigger(i, -1)}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label="Move trigger up"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Move down"
                    disabled={i === triggers.length - 1}
                    onClick={() => onMoveTrigger(i, 1)}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label="Move trigger down"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  title="Remove trigger"
                  onClick={() => onRemoveTrigger(i)}
                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Remove trigger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function TriggerConfig({
  type,
  jobTitle,
  jobId,
  initialInfo,
  isEditing,
  onCancel,
  onAdd,
  scrollContainerRef,
}: {
  type: TriggerType;
  jobTitle: string;
  jobId: string | number | null;
  initialInfo: TriggerInfo | null;
  isEditing: boolean;
  onCancel: () => void;
  onAdd: (info: TriggerInfo) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [emails, setEmails] = useState("");
  const [comment, setComment] = useState("");
  const [tagName, setTagName] = useState("");
  const [tagToRemove, setTagToRemove] = useState("");
  const [todoItem, setTodoItem] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentUpload, setAttachmentUpload] =
    useState<StageTriggerAttachmentUploadResponse | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const subjectRef = useRef<HTMLInputElement | null>(null);
  const messageRef = useRef<HTMLTextAreaElement | null>(null);

  const apiName = TRIGGER_TO_API[type];
  const submitLabel = isEditing ? "Save trigger" : "Add trigger";

  useEffect(() => {
    if (!initialInfo || initialInfo.trigger_name !== type) {
      setSubject("");
      setMessage("");
      setTemplateId("");
      setEmails("");
      setComment("");
      setTagName("");
      setTagToRemove("");
      setTodoItem("");
      setAttachmentFile(null);
      setAttachmentUpload(null);
      setAttachmentError(null);
      setAttachmentUploading(false);
      return;
    }

    const j = initialInfo.json_data;
    switch (type) {
      case "send_message":
        setSubject(typeof j.subject === "string" ? j.subject : "");
        setMessage(typeof j.message === "string" ? j.message : "");
        setTemplateId("");
        setAttachmentFile(null);
        setAttachmentError(null);
        setAttachmentUploading(false);
        setAttachmentUpload(
          (j as any)?.attachment &&
            typeof (j as any).attachment === "object" &&
            typeof (j as any).attachment.object_path === "string"
            ? ((j as any).attachment as StageTriggerAttachmentUploadResponse)
            : null,
        );
        break;
      case "share_candidate":
        setSubject(typeof j.subject === "string" ? j.subject : "");
        setMessage(typeof j.message === "string" ? j.message : "");
        setEmails(
          typeof j.emails === "string"
            ? j.emails
            : Array.isArray(j.emails)
              ? (j.emails as unknown[]).map(String).join("\n")
              : "",
        );
        break;
      case "add_comment":
        setComment(typeof j.comment === "string" ? j.comment : "");
        break;
      case "tag_candidate":
        setTagName(typeof j.tag === "string" ? j.tag : "");
        break;
      case "remove_tag":
        setTagToRemove(typeof j.tag === "string" ? j.tag : "");
        break;
      case "todo_list": {
        const items = j.items;
        setTodoItem(
          Array.isArray(items)
            ? items.map(String).join(", ")
            : typeof items === "string"
              ? items
              : "",
        );
        break;
      }
      default:
        break;
    }
  }, [initialInfo, type]);

  const insertToken = useCallback(
    (field: "subject" | "message", token: string) => {
      if (field === "subject") {
        const input = subjectRef.current;
        const base = subject;
        if (!input) {
          setSubject(
            (prev) =>
              `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${token}`,
          );
          return;
        }
        const start = input.selectionStart ?? base.length;
        const end = input.selectionEnd ?? base.length;
        const next = `${base.slice(0, start)}${token}${base.slice(end)}`;
        setSubject(next);
        requestAnimationFrame(() => {
          input.focus();
          const caret = start + token.length;
          input.setSelectionRange(caret, caret);
        });
        return;
      }

      const textarea = messageRef.current;
      const base = message;
      if (!textarea) {
        setMessage((prev) => `${prev}${prev ? "\n" : ""}${token}`);
        return;
      }
      const start = textarea.selectionStart ?? base.length;
      const end = textarea.selectionEnd ?? base.length;
      const next = `${base.slice(0, start)}${token}${base.slice(end)}`;
      setMessage(next);
      requestAnimationFrame(() => {
        textarea.focus();
        const caret = start + token.length;
        textarea.setSelectionRange(caret, caret);
      });
    },
    [message, subject],
  );

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [scrollContainerRef]);

  if (type === "send_message") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-medium text-sky-800"
          >
            Email
          </button>
        </div>
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">
            Subject *
          </div>
          <input
            ref={subjectRef}
            type="text"
            value={subject}
            onFocus={scrollToBottom}
            onMouseDown={scrollToBottom}
            onKeyDown={(e) => {
              const el = e.currentTarget;
              const start = el.selectionStart ?? 0;
              const end = el.selectionEnd ?? start;
              const hasSelection = end > start;
              const isDeleteKey = e.key === "Backspace" || e.key === "Delete";

              if (isDeleteKey && !hasSelection) {
                const removed = removeWholeTokenByAction(
                  subject,
                  start,
                  e.key as "Backspace" | "Delete",
                );
                if (removed) {
                  e.preventDefault();
                  setSubject(removed.text);
                  requestAnimationFrame(() => {
                    const node = subjectRef.current;
                    if (!node) return;
                    node.focus();
                    node.setSelectionRange(removed.cursor, removed.cursor);
                  });
                }
              }
            }}
            onClick={(e) => {
              const el = e.currentTarget;
              const pos = el.selectionStart ?? 0;
              const tokenRange = findTokenRangeAt(subject, pos);
              if (!tokenRange) return;
              requestAnimationFrame(() => {
                const node = subjectRef.current;
                if (!node) return;
                node.setSelectionRange(tokenRange.start, tokenRange.start);
              });
            }}
            onChange={(e) => {
              const el = e.currentTarget;
              const { text, cursor } = sanitizeWithCursor(
                el.value,
                el.selectionStart,
              );
              setSubject(text);
              requestAnimationFrame(() => {
                const node = subjectRef.current;
                if (!node) return;
                node.setSelectionRange(cursor, cursor);
              });
            }}
            placeholder="Subject"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
        </label>
        <label>
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-600">Message</div>
            <div className="flex flex-wrap justify-end gap-1.5">
              {SEND_MESSAGE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplateId(tpl.id);
                    setSubject(tpl.subject);
                    setMessage(tpl.message);
                    scrollToBottom();
                  }}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                    templateId === tpl.id
                      ? "border-violet-300 bg-violet-100 text-violet-800"
                      : "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 hover:bg-fuchsia-100",
                  )}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
          <textarea
            ref={messageRef}
            rows={7}
            value={message}
            onFocus={scrollToBottom}
            onMouseDown={scrollToBottom}
            onKeyDown={(e) => {
              const el = e.currentTarget;
              const start = el.selectionStart ?? 0;
              const end = el.selectionEnd ?? start;
              const hasSelection = end > start;
              const isDeleteKey = e.key === "Backspace" || e.key === "Delete";

              if (isDeleteKey && !hasSelection) {
                const removed = removeWholeTokenByAction(
                  message,
                  start,
                  e.key as "Backspace" | "Delete",
                );
                if (removed) {
                  e.preventDefault();
                  setMessage(removed.text);
                  requestAnimationFrame(() => {
                    const node = messageRef.current;
                    if (!node) return;
                    node.focus();
                    node.setSelectionRange(removed.cursor, removed.cursor);
                  });
                }
              }
            }}
            onClick={(e) => {
              const el = e.currentTarget;
              const pos = el.selectionStart ?? 0;
              const tokenRange = findTokenRangeAt(message, pos);
              if (!tokenRange) return;
              requestAnimationFrame(() => {
                const node = messageRef.current;
                if (!node) return;
                node.setSelectionRange(tokenRange.start, tokenRange.start);
              });
            }}
            onChange={(e) => {
              const el = e.currentTarget;
              const { text, cursor } = sanitizeWithCursor(
                el.value,
                el.selectionStart,
              );
              setMessage(text);
              requestAnimationFrame(() => {
                const node = messageRef.current;
                if (!node) return;
                node.setSelectionRange(cursor, cursor);
              });
            }}
            placeholder="Message content..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
        </label>
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600">
            Variables (click to insert)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MESSAGE_VARIABLES.map((v) => (
              <button
                key={v.token}
                type="button"
                onClick={() => insertToken("message", v.token)}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100"
                title={`${v.label} (${v.token})`}
              >
                {v.token}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500">
            Variables remain locked and cannot be edited.
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-slate-600">
            Attachment (optional)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setAttachmentError(null);
                setAttachmentUpload(null);
                setAttachmentFile(null);
                if (!file) return;

                const maxBytes = 10 * 1024 * 1024;
                if (file.size > maxBytes) {
                  setAttachmentError("Max file size is 10MB.");
                  return;
                }

                const name = file.name.toLowerCase();
                const allowedExt = [".pdf", ".doc", ".docx", ".txt"];
                const okExt = allowedExt.some((ext) => name.endsWith(ext));
                if (!okExt) {
                  setAttachmentError(
                    "Only PDF, DOC/DOCX, or TXT files are allowed.",
                  );
                  return;
                }
                setAttachmentFile(file);
              }}
              className="block text-xs text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-50"
            />
            {attachmentFile ? (
              <span className="text-xs text-slate-600">{attachmentFile.name}</span>
            ) : attachmentUpload?.filename ? (
              <span className="text-xs text-slate-600">
                Current: {attachmentUpload.filename}
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Allowed: PDF, DOC/DOCX, TXT. Max 10MB.
          </div>
          {attachmentError ? (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {attachmentError}
            </div>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={attachmentUploading}
            onClick={async () => {
              setAttachmentError(null);
              let uploaded: StageTriggerAttachmentUploadResponse | null =
                attachmentUpload;

              if (attachmentFile) {
                if (!jobId) {
                  setAttachmentError(
                    "Save job description first to upload attachments.",
                  );
                  return;
                }
                setAttachmentUploading(true);
                try {
                  const fd = new FormData();
                  fd.append("file", attachmentFile);
                  uploaded = await apiFormData<StageTriggerAttachmentUploadResponse>(
                    `/jobs/${jobId}/stage-trigger-attachments`,
                    fd,
                  );
                  setAttachmentUpload(uploaded);
                  setAttachmentFile(null);
                } catch (err: any) {
                  setAttachmentError(
                    err?.message ?? "Failed to upload attachment",
                  );
                  return;
                } finally {
                  setAttachmentUploading(false);
                }
              }

              onAdd({
                trigger_name: apiName,
                json_data: {
                  channel: "email",
                  subject,
                  message,
                  ...(uploaded ? { attachment: uploaded } : {}),
                },
              });
            }}
          >
            {attachmentUploading ? "Uploading…" : submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (type === "share_candidate") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">
            Email addresses
          </div>
          <Textarea
            rows={2}
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            placeholder="One address per line."
          />
        </label>
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">Subject</div>
          <Input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Please help me review candidates."
          />
        </label>
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">Message</div>
          <Textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hi, If you have a moment, it would be great to hear your feedback on this candidate."
          />
        </label>
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600">
            Candidate information
          </div>
          {[
            "Personal information",
            "LinkedIn",
            "Resume",
            "Pitch",
            "Locations",
            "Candidate documents",
            "Recommendations",
            "Internal documents",
            "Candidate comments",
            "Candidate reviews",
          ].map((opt) => (
            <label key={opt} className="flex items-center gap-2 text-xs">
              <input type="checkbox" defaultChecked className="rounded" />
              {opt}
            </label>
          ))}
        </div>
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600">{jobTitle}</div>
          {[
            "Cover letter",
            "Interview Kits",
            "Application comments",
            "Application reviews",
          ].map((opt, i) => (
            <label key={opt} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                defaultChecked={i < 2}
                className="rounded"
              />
              {opt}
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onAdd({
                trigger_name: apiName,
                json_data: { subject, message, emails },
              })
            }
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (type === "add_comment") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">
            Comment template
          </div>
          <Textarea
            rows={3}
            placeholder="Add a comment..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onAdd({
                trigger_name: apiName,
                json_data: { comment: comment || "Add a comment..." },
              })
            }
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (type === "tag_candidate") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">Tag</div>
          <Input
            placeholder="Enter tag name"
            value={tagName}
            onChange={(e) => setTagName(e.target.value)}
          />
        </label>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onAdd({
                trigger_name: apiName,
                json_data: { tag: tagName || "shortlist" },
              })
            }
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (type === "remove_tag") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">
            Tag to remove
          </div>
          <Input
            placeholder="Enter tag name"
            value={tagToRemove}
            onChange={(e) => setTagToRemove(e.target.value)}
          />
        </label>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onAdd({
                trigger_name: apiName,
                json_data: { tag: tagToRemove || "" },
              })
            }
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (type === "todo_list") {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
        <label>
          <div className="mb-1 text-xs font-medium text-slate-600">
            To-do items
          </div>
          <Input
            placeholder="Add to-do item"
            value={todoItem}
            onChange={(e) => setTodoItem(e.target.value)}
          />
        </label>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onAdd({
                trigger_name: apiName,
                json_data: { items: todoItem ? [todoItem] : [] },
              })
            }
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
