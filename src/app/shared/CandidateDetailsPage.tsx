import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiJson, type ApiError } from "../api/client";
import { parsePublicShareState } from "../api/candidateShare";
import { useAuth } from "../auth/AuthContext";
import {
  usePageHeaderActionsToolbar,
  usePageHeaderTitleLeading,
} from "../layout/PageHeaderToolbar";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import {
  isCompanyScopedRole,
  toBackendCreatedByType,
  type UserRole,
} from "../auth/types";
import {
  CandidateProfilePanel,
  type ExtractedCandidateData,
  type PendingPersonalSaveUpdates,
  type TabId,
} from "../components/CandidateProfilePanel";
import {
  applyBatchItemToPending,
  buildPayloadFingerprint,
  buildPersonalPayloadFromAddDraft,
  isPendingCandidateFromAddState,
  mergeDraftIntoExtracted,
  parseDuplicateCandidateError,
  patchCandidatePersonal,
  ratingsEqual,
  saveCandidateFromAddFlow,
  syncPendingIntoBatch,
  type PendingCandidateFromAddState,
} from "./addCandidateSave";
import { duplicateCandidateTitle } from "./duplicateCandidateCopy";
import {
  buildCandidateDetailsPath,
  type CandidateDetailResponse,
  isCandidateDetailsLocationState,
  parseCandidateDetailsSearch,
  persistKanbanCandidateReturnTo,
  toExtractedCandidateData,
} from "./candidateDetailApi";
import {
  pickCandidateProfileImageUrl,
  uploadCandidateProfileImage,
} from "./candidateProfileImage";
import { normalizePipelineStageId } from "./pipelineStage";

function candidateLoadErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    const apiErr = err as ApiError;
    const details =
      apiErr.details && typeof apiErr.details === "object"
        ? (apiErr.details as Record<string, unknown>)
        : null;
    const detail =
      typeof details?.detail === "string" ? details.detail.trim() : "";
    const message =
      typeof details?.message === "string"
        ? details.message.trim()
        : typeof apiErr.message === "string"
          ? apiErr.message.trim()
          : "";
    const name = typeof details?.name === "string" ? details.name.trim() : "";
    const parts = [name, detail || message].filter(Boolean);
    if (parts.length > 0) return parts.join(" — ");
    if (apiErr.status === 403) {
      return "You do not have permission to view this candidate.";
    }
  }
  return "Failed to load candidate details.";
}

function baselineRatingFromPending(pending: PendingCandidateFromAddState | null): number {
  const fromExtract = pending?.draft.extractedCandidate.ratingDisplay;
  if (typeof fromExtract === "number" && Number.isFinite(fromExtract)) {
    return fromExtract;
  }
  if (typeof pending?.draft.rating === "number" && Number.isFinite(pending.draft.rating)) {
    return pending.draft.rating;
  }
  return 0;
}

export function CandidateDetailsPage() {
  const { candidateId: candidateIdParam } = useParams<{ candidateId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { push: pushToast } = useToast();
  const urlParams = useMemo(
    () => parseCandidateDetailsSearch(searchParams.toString()),
    [searchParams],
  );

  const pendingFromAdd = isPendingCandidateFromAddState(location.state)
    ? location.state
    : null;
  const isNewPending = candidateIdParam === "new";

  const candidateIdNum = useMemo(() => {
    if (isNewPending) return null;
    const n = Number.parseInt(candidateIdParam ?? "", 10);
    return Number.isFinite(n) ? n : null;
  }, [candidateIdParam, isNewPending]);

  const [candidateDetail, setCandidateDetail] =
    useState<ExtractedCandidateData | null>(null);
  const [candidateComments, setCandidateComments] = useState<
    CandidateDetailResponse["candidates_comments"]
  >(null);
  const [cardComments, setCardComments] = useState<
    CandidateDetailResponse["comments"]
  >(null);
  const [profileImageUrl, setProfileImageUrl] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [companyName, setCompanyName] = useState<string | undefined>();
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | undefined>();
  const [jobDescription, setJobDescription] = useState("");
  const [publicShareUrl, setPublicShareUrl] = useState<string | null>(null);
  const [publicShareActive, setPublicShareActive] = useState(false);

  const [pendingSave, setPendingSave] = useState<PendingCandidateFromAddState | null>(
    pendingFromAdd,
  );
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Set when a manual add was refused as a duplicate; drives the duplicate modal. */
  const [duplicateExisting, setDuplicateExisting] = useState<{
    candidateId: number;
    jobId: string | null;
    message: string;
    /** Server moved the existing candidate back into the pipeline (was rejected/underrated). */
    reactivated: boolean;
  } | null>(null);
  /** Rating before any create-flow edits (from extract / initial draft). */
  const [createBaselineRating, setCreateBaselineRating] = useState(() =>
    baselineRatingFromPending(pendingFromAdd),
  );
  /** generate_IQ choice from personal save / rating-change modal during create. */
  const [pendingGenerateIqForCreate, setPendingGenerateIqForCreate] = useState<
    boolean | null
  >(() => pendingFromAdd?.generate_IQ ?? null);

  const resolvedJobId = urlParams.jobId?.trim() || pendingSave?.evaluateJobId || "";
  const panelCandidateId =
    candidateIdNum ?? pendingSave?.draft.extractedCandidateId ?? undefined;
  const candidateReturnTo = isCandidateDetailsLocationState(location.state)
    ? location.state.candidateReturnTo
    : undefined;

  useEffect(() => {
    if (!candidateReturnTo?.kanbanJob?.job_id) return;
    persistKanbanCandidateReturnTo(candidateReturnTo);
  }, [candidateReturnTo]);

  const handleBack = useCallback(() => {
    if (!candidateReturnTo?.pathname) {
      navigate(-1);
      return;
    }
    persistKanbanCandidateReturnTo(null);
    const search = new URLSearchParams(candidateReturnTo.search ?? "");
    if (candidateReturnTo.kanbanJob?.job_id) {
      search.set("jobId", candidateReturnTo.kanbanJob.job_id);
    }
    const suffix = search.toString();
    navigate(
      {
        pathname: candidateReturnTo.pathname,
        search: suffix ? `?${suffix}` : "",
      },
      {
        state: {
          ...(candidateReturnTo.kanbanJob
            ? { kanbanJob: candidateReturnTo.kanbanJob }
            : {}),
          ...(candidateReturnTo.showRejectedCandidates
            ? { showRejectedCandidates: true }
            : {}),
          ...(candidateReturnTo.showUnderratedCandidates
            ? { showUnderratedCandidates: true }
            : {}),
        },
      },
    );
  }, [candidateReturnTo, navigate]);

  const backLabel = useMemo(() => {
    if (!candidateReturnTo?.pathname) return "Back";
    if (candidateReturnTo.pathname === "/candidates/jobs-with-candidates") {
      return "All candidates";
    }
    if (candidateReturnTo.pathname === "/candidates") {
      return "Board";
    }
    return "Back";
  }, [candidateReturnTo?.pathname]);

  useEffect(() => {
    if (pendingFromAdd) {
      setPendingSave(pendingFromAdd);
      setCreateBaselineRating(baselineRatingFromPending(pendingFromAdd));
      setPendingGenerateIqForCreate(pendingFromAdd.generate_IQ ?? null);
    }
  }, [pendingFromAdd]);

  const batchCount = pendingSave?.batch?.length ?? 0;
  const batchIndex = pendingSave?.batchIndex ?? 0;
  const showBatchPagination = batchCount > 1;

  const switchBatchCandidate = useCallback(
    (nextIndex: number) => {
      if (!pendingSave?.batch?.length) return;
      if (nextIndex < 0 || nextIndex >= pendingSave.batch.length) return;
      if (nextIndex === (pendingSave.batchIndex ?? 0)) return;

      const synced = syncPendingIntoBatch(pendingSave, {
        ratingBaseline: createBaselineRating,
      });
      const nextItem = synced.batch![nextIndex]!;
      const nextState = applyBatchItemToPending(synced, nextItem, nextIndex);

      setSaveError(null);
      setCreateBaselineRating(
        nextItem.ratingBaseline ?? baselineRatingFromPending(nextState),
      );
      setPendingGenerateIqForCreate(nextState.generate_IQ ?? null);
      setPendingSave(nextState);

      const pathId = nextState.draft.extractedCandidateId ?? "new";
      navigate(
        buildCandidateDetailsPath(pathId, {
          jobId: nextState.evaluateJobId || undefined,
        }),
        { replace: true, state: nextState },
      );
    },
    [pendingSave, navigate, createBaselineRating],
  );

  const isCompanyScopedUser =
    user?.role != null && isCompanyScopedRole(user.role as UserRole);
  const showCandidateProfileRightPanel = !isCompanyScopedUser;

  const applyCandidateDetailResponse = useCallback(
    (res: CandidateDetailResponse) => {
      setCandidateDetail(toExtractedCandidateData(res));
      setCandidateComments(res.candidates_comments ?? null);
      setCardComments(res.comments ?? null);
      setProfileImageUrl(pickCandidateProfileImageUrl(res));
      if (res.job_title?.trim()) setJobTitle(res.job_title.trim());
      const share = parsePublicShareState(res);
      setPublicShareUrl(share.public_share_url);
      setPublicShareActive(share.public_share_active);
    },
    [],
  );

  const refreshCandidateDetail = useCallback(
    async (candidateId: number) => {
      const params = new URLSearchParams();
      if (user?.id) params.set("user_uuid", user.id);
      const suffix = params.toString() ? `?${params.toString()}` : "";
      const res = await apiJson<CandidateDetailResponse>(
        `/candidates/${candidateId}${suffix}`,
      );
      applyCandidateDetailResponse(res);
    },
    [applyCandidateDetailResponse, user?.id],
  );

  useEffect(() => {
    if (pendingSave) {
      setCandidateDetail(
        mergeDraftIntoExtracted(pendingSave.draft, resolvedJobId || undefined),
      );
      setCandidateComments(null);
      setCardComments(null);
      setProfileImageUrl(
        pickCandidateProfileImageUrl(pendingSave.draft.fetchResponseExtras ?? {}) ||
          undefined,
      );
      setJobTitle(pendingSave.evaluateJobTitle);
      setCompanyName(pendingSave.evaluateJobClient);
      setJobDescription(pendingSave.evaluateJobDescription ?? "");
      setPublicShareUrl(null);
      setPublicShareActive(false);
      setLoadError(null);
      setLoading(false);
      return;
    }

    if (candidateIdNum == null) {
      setLoading(false);
      setLoadError(null);
      setCandidateDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setCandidateDetail(null);
    setCandidateComments(null);
    setCardComments(null);
    setProfileImageUrl(undefined);
    setPublicShareUrl(null);
    setPublicShareActive(false);
    const params = new URLSearchParams();
    if (user?.id) params.set("user_uuid", user.id);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    apiJson<CandidateDetailResponse>(`/candidates/${candidateIdNum}${suffix}`)
      .then((res) => {
        if (cancelled) return;
        setLoadError(null);
        applyCandidateDetailResponse(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(candidateLoadErrorMessage(err));
          setCandidateDetail(null);
          setCandidateComments(null);
          setCardComments(null);
          setProfileImageUrl(undefined);
          setPublicShareUrl(null);
          setPublicShareActive(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    applyCandidateDetailResponse,
    candidateIdNum,
    user?.id,
    pendingSave,
    resolvedJobId,
  ]);

  useEffect(() => {
    const jobId = resolvedJobId;
    if (!jobId || !user?.id) return;
    if (pendingSave?.evaluateJobTitle) return;
    let cancelled = false;
    apiJson<{
      jobs?: Array<{
        job_id: number;
        job_title: string;
        client: string;
        job_description?: string;
        company_logo_url?: string;
      }>;
    }>(`/jobs?user_uuid=${encodeURIComponent(user.id)}&page=0`)
      .then((res) => {
        if (cancelled) return;
        const j = (res?.jobs ?? []).find((x) => String(x.job_id) === jobId);
        if (j) {
          setJobTitle(j.job_title);
          setCompanyName(j.client || undefined);
          setJobDescription(j.job_description ?? "");
          setCompanyLogoUrl(j.company_logo_url ?? undefined);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resolvedJobId, user?.id, pendingSave?.evaluateJobTitle]);

  const saveFingerprint = useMemo(() => {
    if (!pendingSave || !user?.id) return null;
    return buildPayloadFingerprint(
      pendingSave.draft,
      pendingSave.draft.extractedCandidate,
      pendingSave.evaluateJobId,
      pendingSave.draft.extractedCandidateStatus,
      pendingSave.draft.fetchResponseExtras,
      pendingSave.resumeFile,
      { id: user.id, role: toBackendCreatedByType(user.role as UserRole) },
    );
  }, [pendingSave, user]);

  const showCandidateDataSave = Boolean(
    pendingSave &&
      saveFingerprint &&
      (pendingSave.draft.lastSavedPayloadFingerprint == null ||
        saveFingerprint !== pendingSave.draft.lastSavedPayloadFingerprint),
  );

  const handleSaveFromAdd = useCallback(async () => {
    if (!pendingSave || !user?.id || !user?.role) return;
    setSaveLoading(true);
    setSaveError(null);
    setDuplicateExisting(null);
    try {
      const result = await saveCandidateFromAddFlow({
        draft: pendingSave.draft,
        extracted: pendingSave.draft.extractedCandidate,
        jobId: pendingSave.evaluateJobId,
        status: pendingSave.draft.extractedCandidateStatus,
        resumeFile: pendingSave.resumeFile,
        profileImageFile: pendingSave.profileImageFile,
        user: { id: user.id, role: user.role as UserRole },
        uploadProfileImage: (candidateId, file) =>
          uploadCandidateProfileImage(candidateId, user.id, file),
      });

      // Reactivated duplicate: the server moved the existing candidate back into
      // the pipeline and created nothing. Say so and let them choose to open it,
      // rather than silently landing them on someone else's profile.
      if (result.isDuplicate && result.candidateId != null) {
        setDuplicateExisting({
          candidateId: result.candidateId,
          jobId: pendingSave.evaluateJobId || null,
          message:
            result.message?.trim() ||
            "This candidate already exists for this job.",
          reactivated: result.isReactivated,
        });
        return;
      }

      setCandidateDetail(
        mergeDraftIntoExtracted(result.draft, pendingSave.evaluateJobId),
      );
      if (result.profileImageUrl) {
        setProfileImageUrl(result.profileImageUrl);
      }

      const ratingChanged = !ratingsEqual(
        result.draft.rating,
        createBaselineRating,
      );
      if (result.candidateId != null && ratingChanged) {
        await patchCandidatePersonal(
          result.candidateId,
          buildPersonalPayloadFromAddDraft(
            result.draft,
            pendingGenerateIqForCreate ?? false,
          ),
        );
        setCreateBaselineRating(result.draft.rating);
        setPendingGenerateIqForCreate(null);
      }

      const updatedPending = syncPendingIntoBatch(
        {
          ...pendingSave,
          draft: result.draft,
          profileImageFile: null,
          returnTo: pendingSave.returnTo,
        },
        {
          ratingBaseline: ratingChanged
            ? result.draft.rating
            : createBaselineRating,
        },
      );
      setPendingSave(updatedPending);
      // Same as before: only rewrite URL when creating from /new (or missing id).
      if (result.candidateId != null && (isNewPending || candidateIdNum == null)) {
        navigate(
          buildCandidateDetailsPath(result.candidateId, {
            jobId: pendingSave.evaluateJobId || undefined,
          }),
          { replace: true, state: updatedPending },
        );
      }
      if (result.candidateId != null && ratingChanged) {
        const id = result.candidateId;
        // Run after pendingSave effect merges draft so API data (e.g. IQ) wins.
        window.setTimeout(() => {
          void refreshCandidateDetail(id).catch(() => {});
        }, 0);
      }

      const serverMessage = result.message?.trim();
      if (serverMessage) {
        setSaveError(serverMessage);
        pushToast({
          title: serverMessage,
          duration: 10000,
        });
      }
    } catch (e: unknown) {
      const duplicate = parseDuplicateCandidateError(e);
      if (duplicate) {
        // Nothing was created. The modal carries the message and the way forward,
        // so deliberately no header error and no toast here.
        setDuplicateExisting({
          candidateId: duplicate.candidateId,
          jobId:
            duplicate.jobId != null
              ? String(duplicate.jobId)
              : pendingSave.evaluateJobId || null,
          message: duplicate.message,
          reactivated: false,
        });
        return;
      }
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to save candidate data";
      setSaveError(msg);
      pushToast({
        title: msg,
        duration: 10000,
      });
    } finally {
      setSaveLoading(false);
    }
  }, [
    pendingSave,
    user,
    navigate,
    isNewPending,
    candidateIdNum,
    createBaselineRating,
    pendingGenerateIqForCreate,
    refreshCandidateDetail,
    pushToast,
  ]);

  const handlePendingPersonalSave = useCallback(
    (
      updates: PendingPersonalSaveUpdates,
      options?: { generate_IQ: boolean },
    ) => {
      if (options?.generate_IQ != null) {
        setPendingGenerateIqForCreate(options.generate_IQ);
      }
      setPendingSave((prev) => {
        if (!prev) return prev;
        const nameParts = updates.name.trim().split(/\s+/).filter(Boolean);
        const emails = updates.email
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
        const ratingNum = Number.parseFloat(updates.rating);
        const updatedDraft = {
          ...prev.draft,
          firstName: nameParts[0] ?? "",
          lastName: nameParts.slice(1).join(" "),
          emails: emails.length > 0 ? emails : prev.draft.emails,
          phone: updates.phone,
          address: updates.address,
          linkedIn: updates.linkedin,
          rating: Number.isFinite(ratingNum) ? ratingNum : prev.draft.rating,
          extractedCandidate: {
            ...prev.draft.extractedCandidate,
            name: updates.name.trim(),
            email: emails[0] ?? prev.draft.extractedCandidate.email,
            phone: updates.phone,
            linkedIn: updates.linkedin,
            address: updates.address,
            seniority: updates.seniority,
            salaryExpectation: updates.salary_expectation.trim() || undefined,
            language: updates.language,
            ratingDisplay: Number.isFinite(ratingNum)
              ? ratingNum
              : prev.draft.extractedCandidate.ratingDisplay,
          },
        };
        setCandidateDetail(
          mergeDraftIntoExtracted(updatedDraft, resolvedJobId || undefined),
        );
        return syncPendingIntoBatch({
          ...prev,
          draft: updatedDraft,
          generate_IQ:
            options?.generate_IQ != null
              ? options.generate_IQ
              : prev.generate_IQ,
        });
      });
    },
    [resolvedJobId],
  );

  const handleBackToAddCandidates = useCallback(() => {
    if (!pendingSave) {
      navigate(-1);
      return;
    }
    const synced = syncPendingIntoBatch(pendingSave, {
      ratingBaseline: createBaselineRating,
    });
    const returnTo = synced.returnTo;
    if (!returnTo?.pathname) {
      navigate(-1);
      return;
    }
    navigate(returnTo.pathname, {
      state: {
        reopenAddCandidate: true,
        addCandidateRestore: synced,
        ...(returnTo.kanbanJob ? { kanbanJob: returnTo.kanbanJob } : {}),
      },
    });
  }, [pendingSave, navigate, createBaselineRating]);

  const pageHeaderRightActions = useMemo(() => {
    if (!pendingSave) return null;
    if (!showCandidateDataSave && !saveError) return null;
    return (
      <div className="page-header-candidate-add-tools">
        {saveError ? (
          <span className="page-header-candidate-add-tools__error" role="alert">
            {saveError}
          </span>
        ) : null}
        {showCandidateDataSave ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleBackToAddCandidates}
            >
              Close
            </Button>
            <Button
              type="button"
              size="md"
              disabled={saveLoading}
              onClick={() => void handleSaveFromAdd()}
            >
              {saveLoading ? "Saving…" : "Save"}
            </Button>
          </>
        ) : null}
      </div>
    );
  }, [
    handleBackToAddCandidates,
    handleSaveFromAdd,
    pendingSave,
    saveError,
    saveLoading,
    showCandidateDataSave,
  ]);

  const headerToolbar = useMemo(() => {
    if (pendingSave) return null;
    return (
      <button
        type="button"
        className="candidate-details-back-btn"
        onClick={handleBack}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        <span>{backLabel}</span>
      </button>
    );
  }, [backLabel, handleBack, pendingSave]);

  // Back/Board should be left of "Candidate details". Page tools stay on the right.
  usePageHeaderTitleLeading(headerToolbar);
  usePageHeaderActionsToolbar(pageHeaderRightActions);

  if (!isNewPending && candidateIdNum == null) {
    return (
      <div className="candidate-details-page">
        <p className="text-sm text-[var(--text-muted)]">Invalid candidate.</p>
      </div>
    );
  }

  if (isNewPending && !pendingSave) {
    return (
      <div className="candidate-details-page">
        <p className="text-sm text-[var(--text-muted)]">
          No candidate data. Add a candidate and use Next to open this view.
        </p>
      </div>
    );
  }

  if (!pendingSave && !loading && loadError) {
    return (
      <div className="candidate-details-page">
        <div
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          role="alert"
        >
          {loadError}
        </div>
        <div className="mt-4">
          <Button type="button" variant="secondary" onClick={handleBack}>
            {backLabel}
          </Button>
        </div>
      </div>
    );
  }

  const stage = normalizePipelineStageId(
    candidateDetail?.stage ??
      pendingSave?.draft.extractedCandidateStatus ??
      "inbox",
  );

  const initialTab: TabId | undefined = urlParams.tab;
  const initialRequestAction =
    urlParams.requestType || urlParams.scheduledInterviewAt
      ? {
          requestType: urlParams.requestType,
          scheduledInterviewAt: urlParams.scheduledInterviewAt,
        }
      : undefined;

  const candidateSource =
    urlParams.source ?? candidateDetail?.source ?? undefined;
  const stageTimeLabel = urlParams.stageTime;

  return (
    <div className="candidate-details-page">
      {showBatchPagination ? (
        <div
          className="candidate-details-batch-pagination all-candidates-pagination all-candidates-pagination--inline"
          role="navigation"
          aria-label="Candidate preview pagination"
        >
          <span className="all-candidates-pagination__status">
            Candidate {batchIndex + 1} of {batchCount}
          </span>
          <div className="all-candidates-pagination__actions">
            <button
              type="button"
              className="all-candidates-pagination__nav"
              disabled={batchIndex <= 0}
              onClick={() => switchBatchCandidate(batchIndex - 1)}
              aria-label="Previous candidate"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Prev
            </button>
            {Array.from({ length: batchCount }, (_, i) => (
              <button
                key={i}
                type="button"
                className="all-candidates-pagination__page"
                data-active={i === batchIndex ? "true" : "false"}
                onClick={() => switchBatchCandidate(i)}
                aria-label={`Candidate ${i + 1}`}
                aria-current={i === batchIndex ? "page" : undefined}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              className="all-candidates-pagination__nav"
              disabled={batchIndex >= batchCount - 1}
              onClick={() => switchBatchCandidate(batchIndex + 1)}
              aria-label="Next candidate"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
      <CandidateProfilePanel
        key={
          pendingSave
            ? `add-batch-${pendingSave.batchIndex ?? 0}-${panelCandidateId ?? "new"}`
            : `candidate-${panelCandidateId ?? "none"}`
        }
        jobTitle={jobTitle || pendingSave?.evaluateJobTitle || ""}
        companyName={companyName}
        companyLogoUrl={companyLogoUrl}
        jobDescription={jobDescription}
        jobId={resolvedJobId || undefined}
        candidateId={panelCandidateId ?? undefined}
        comments={cardComments ?? null}
        candidatesComments={candidateComments ?? null}
        candidate={
          candidateDetail ??
          (loading
            ? undefined
            : {
                candidateId: panelCandidateId,
                jobId: resolvedJobId
                  ? Number.parseInt(resolvedJobId, 10)
                  : undefined,
                name: "",
                email: "",
                phone: "",
                linkedIn: "",
                address: "",
                tags: [],
                summary: [],
              })
        }
        stage={stage}
        loading={loading}
        profileImageUrl={profileImageUrl}
        showRightPanel={showCandidateProfileRightPanel}
        initialTab={initialTab}
        initialRequestAction={initialRequestAction}
        candidateSource={candidateSource}
        stageTimeLabel={stageTimeLabel}
        onResumeUpdated={(resumeUrl) =>
          setCandidateDetail((prev) =>
            prev ? { ...prev, resumeUrl } : prev,
          )
        }
        onEvaluationUpdated={(evaluationText) =>
          setCandidateDetail((prev) =>
            prev ? { ...prev, evaluationText } : prev,
          )
        }
        onInterviewQuestionsUpdated={(interviewQuestionsByLevel) =>
          setCandidateDetail((prev) =>
            prev ? { ...prev, interviewQuestionsByLevel } : prev,
          )
        }
        onPersonalSaved={
          panelCandidateId != null
            ? () => refreshCandidateDetail(panelCandidateId)
            : undefined
        }
        onDeletedFromJob={handleBack}
        publicShareUrl={publicShareUrl}
        publicShareActive={publicShareActive}
        onPublicShareUpdated={(next) => {
          setPublicShareUrl(next.public_share_url);
          setPublicShareActive(next.public_share_active);
          if (candidateIdNum != null) {
            void refreshCandidateDetail(candidateIdNum);
          }
        }}
        pendingPersonalSave={
          pendingSave
            ? {
                onSave: handlePendingPersonalSave,
                onRatingChange: (rating) => {
                  const ratingNum = Number.parseFloat(rating);
                  if (!Number.isFinite(ratingNum)) return;
                  setPendingSave((prev) => {
                    if (!prev) return prev;
                    const updatedDraft = { ...prev.draft, rating: ratingNum };
                    setCandidateDetail(
                      mergeDraftIntoExtracted(
                        updatedDraft,
                        resolvedJobId || undefined,
                      ),
                    );
                    return syncPendingIntoBatch({
                      ...prev,
                      draft: updatedDraft,
                    });
                  });
                },
                onGenerateIqChoice: (generateIq) => {
                  setPendingGenerateIqForCreate(generateIq);
                  setPendingSave((prev) =>
                    prev
                      ? syncPendingIntoBatch({
                          ...prev,
                          generate_IQ: generateIq,
                        })
                      : prev,
                  );
                },
              }
            : undefined
        }
      />

      <Modal
        open={duplicateExisting != null}
        onClose={() => setDuplicateExisting(null)}
        title={duplicateCandidateTitle(duplicateExisting?.reactivated === true)}
        description={duplicateExisting?.message}
        contentClassName="max-w-xl"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDuplicateExisting(null)}
            >
              Close
            </Button>
            <Button
              onClick={() => {
                if (!duplicateExisting) return;
                const target = buildCandidateDetailsPath(
                  duplicateExisting.candidateId,
                  { jobId: duplicateExisting.jobId ?? undefined },
                );
                setDuplicateExisting(null);
                navigate(target);
              }}
            >
              Open existing profile
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-muted)]">
          {duplicateExisting?.reactivated
            ? "No new candidate was created — the existing one was moved back into In Consideration. Open their profile to carry on from there."
            : "No new candidate was created. Open the existing profile to review them, or close this and correct the email or LinkedIn URL if this is a different person."}
        </p>
      </Modal>
    </div>
  );
}
