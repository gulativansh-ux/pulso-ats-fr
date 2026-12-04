import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiJson } from "../api/client";
import {
  getCountryCode,
  getCurrencyForCountry,
} from "../data/countryCurrency";
import { LATIN_AMERICAN_COUNTRIES } from "../data/latinAmericanCountries";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Textarea } from "../ui/Textarea";
import { cn } from "../ui/cn";
import {
  brandLogoImgHtml,
  normalizeOfferHtmlLogoForEmail,
  type BrandLogoVariant,
} from "./brand/brandAssets";

const OFFER_PERKS = [
  { id: "remote", label: "Remote-friendly" },
  { id: "equipment", label: "Equipment budget" },
  { id: "pto", label: "Flexible PTO" },
  { id: "learning", label: "Learning budget" },
] as const;

const DEFAULT_OFFER_EMAIL_BODY = `Kindly attach this offer letter with the email and review the details with the candidate.

Please let us know if any clarification is needed before proceeding.`;

type OfferValidationKey =
  | "salaryCountry"
  | "salaryAmount"
  | "startDate"
  | "pto"
  | "equipment"
  | "senderName"
  | "perks"
  | "emailBody"
  | "preview";

function escapeHtml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isoToFlagEmoji(iso2: string) {
  const s = iso2.trim().toUpperCase();
  if (s.length !== 2) return "";
  const A = 0x1f1e6;
  const a = "A".codePointAt(0) ?? 65;
  const c1 = s.codePointAt(0);
  const c2 = s.codePointAt(1);
  if (c1 == null || c2 == null) return "";
  const o1 = c1 - a;
  const o2 = c2 - a;
  if (o1 < 0 || o1 > 25 || o2 < 0 || o2 > 25) return "";
  return String.fromCodePoint(A + o1, A + o2);
}

function buildOfferEmailSubject(args: { jobTitle: string }) {
  const t = args.jobTitle.trim();
  return t || "Offer";
}

function buildOfferEmailHtml(args: {
  toName: string;
  jobTitle: string;
  salary: string;
  salaryCurrencySymbol?: string;
  startDate: string;
  frequency: string;
  pto: string;
  equipment: string;
  perks: string[];
  responsibilities: string;
  companyName?: string;
  senderName?: string;
  senderPosition?: string;
  logoVariant?: BrandLogoVariant;
}) {
  const toName = escapeHtml(args.toName.trim() || "Candidate");
  const jobTitle = escapeHtml(args.jobTitle.trim() || "Role");
  const companyName = escapeHtml(args.companyName?.trim() || "");
  const senderName = escapeHtml(args.senderName?.trim() || "");
  const senderPosition = escapeHtml(args.senderPosition?.trim() || "");

  const normalizedDate = args.startDate.trim();
  const parsedDate = normalizedDate ? new Date(normalizedDate) : null;
  const startDateText =
    parsedDate && Number.isFinite(parsedDate.getTime())
      ? parsedDate.toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      : normalizedDate;

  const salarySymbol = args.salaryCurrencySymbol?.trim() ?? "";
  const salaryText = args.salary.trim()
    ? `${salarySymbol}${salarySymbol ? " " : ""}${escapeHtml(args.salary.trim())}`
    : "To be finalized";
  const frequencyText = escapeHtml(args.frequency.trim() || "Monthly");
  const ptoText = escapeHtml(args.pto.trim() || "As per company policy");
  const equipmentText = escapeHtml(
    args.equipment.trim() || "As per role requirements",
  );
  const responsibilities = args.responsibilities.trim()
    ? escapeHtml(args.responsibilities.trim()).replace(/\r?\n/g, "<br />")
    : "";

  const perksHtml =
    args.perks.length > 0
      ? args.perks.map((perk) => `<li>${escapeHtml(perk)}</li>`).join("")
      : "<li>Standard company perks as per policy</li>";

  const optionalResponsibilitiesSection = responsibilities
    ? `<p><strong>Role Responsibilities</strong><br />${responsibilities}</p>`
    : "";
  const optionalLogoSection = brandLogoImgHtml(args.logoVariant ?? "light");

  return `
    ${optionalLogoSection}
    <p>Dear ${toName},</p>
    <p>
      We are pleased to inform you that you have been selected to join
      <strong>${companyName}</strong>. Congratulations—your skills and experience
      stood out, and we are excited to welcome you to our team.
    </p>
    <p><strong>Position Details</strong><br />
      You will be joining <strong>${companyName}</strong> as
      <strong>${jobTitle}</strong>, with your employment commencing on
      <strong>${escapeHtml(startDateText || "the agreed start date")}</strong>.
    </p>
    <p><strong>Compensation &amp; Benefits</strong></p>
    <ul>
      <li><strong>Salary:</strong> ${salaryText} (${frequencyText.toLowerCase()})</li>
      <li><strong>Paid Time Off (PTO):</strong> ${ptoText}</li>
      <li><strong>Equipment Provided:</strong> ${equipmentText}</li>
      <li>
        <strong>Additional Perks:</strong>
        <ul>${perksHtml}</ul>
      </li>
    </ul>
    <p><strong>Work Environment</strong><br />
      At <strong>${companyName}</strong>, we value innovation, ownership, and
      continuous learning. You will be part of a collaborative environment where
      your contributions directly impact the growth and success of our products
      and clients.
    </p>
    ${optionalResponsibilitiesSection}
    <p><strong>Next Steps</strong><br />
      Please confirm your acceptance of this offer by replying to this email.
      Upon acceptance, we will share further onboarding details to ensure a
      smooth start.
    </p>
    <p>
      We are excited about the possibility of you joining
      <strong>${companyName}</strong> and look forward to working together.
    </p>
    <p>
      Warm regards,<br />
      ${senderName}<br />
      ${senderPosition}<br />
      ${companyName}
    </p>
  `;
}

const OfferLetterPreview = memo(function OfferLetterPreview({
  html,
  hasError,
  previewRef,
}: {
  html: string;
  hasError?: boolean;
  previewRef?: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div
      className={cn(
        "form-rich-editor mt-3 max-h-[52vh]",
        hasError && "border-rose-300",
      )}
      ref={previewRef}
    >
      <div
        aria-label="Offer letter preview"
        aria-readonly="true"
        className="form-rich-editor__body offer-preview-content min-h-[220px] max-h-[48vh] overflow-y-auto text-sm leading-relaxed text-[var(--text-secondary)] select-text"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
});

export type CreateOfferModalProps = {
  open: boolean;
  onClose: () => void;
  candidateId: number | null | undefined;
  jobId: number | null | undefined;
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  createdByUserId?: string;
  logoVariant?: BrandLogoVariant;
};

export function CreateOfferModal({
  open,
  onClose,
  candidateId,
  jobId,
  candidateName,
  jobTitle,
  companyName,
  createdByUserId,
  logoVariant = "light",
}: CreateOfferModalProps) {
  const [offerSalary, setOfferSalary] = useState("");
  const [offerSalaryCountry, setOfferSalaryCountry] = useState("");
  const [offerSalaryFrequency, setOfferSalaryFrequency] = useState("monthly");
  const [offerStartDate, setOfferStartDate] = useState("");
  const [offerPto, setOfferPto] = useState("");
  const [offerEquipment, setOfferEquipment] = useState("");
  const [offerEquipmentCustom, setOfferEquipmentCustom] = useState("");
  const [offerResponsibilities, setOfferResponsibilities] = useState(
    DEFAULT_OFFER_EMAIL_BODY,
  );
  const [offerPerks, setOfferPerks] = useState<string[]>([]);
  const [offerSenderName, setOfferSenderName] = useState("");
  const [offerSenderPosition, setOfferSenderPosition] = useState("");
  const [offerValidationErrors, setOfferValidationErrors] = useState<
    Partial<Record<OfferValidationKey, string>>
  >({});
  const [offerSending, setOfferSending] = useState(false);
  const [offerSendError, setOfferSendError] = useState<string | null>(null);
  const [offerSendSuccess, setOfferSendSuccess] = useState(false);
  const offerFieldRefs = useRef<
    Partial<Record<OfferValidationKey, HTMLElement | null>>
  >({});

  useEffect(() => {
    if (!open) return;
    setOfferSalary("");
    setOfferSalaryCountry("");
    setOfferSalaryFrequency("monthly");
    setOfferStartDate("");
    setOfferPto("");
    setOfferEquipment("");
    setOfferEquipmentCustom("");
    setOfferResponsibilities(DEFAULT_OFFER_EMAIL_BODY);
    setOfferPerks([]);
    setOfferSenderName("");
    setOfferSenderPosition("");
    setOfferValidationErrors({});
    setOfferSendError(null);
    setOfferSendSuccess(false);
  }, [open]);

  const clearOfferValidationError = useCallback((key: OfferValidationKey) => {
    setOfferValidationErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const offerPerkLabels = useMemo(
    () =>
      offerPerks
        .map((id) => OFFER_PERKS.find((p) => p.id === id)?.label)
        .filter((v): v is (typeof OFFER_PERKS)[number]["label"] => Boolean(v)),
    [offerPerks],
  );
  const resolvedOfferEquipment =
    offerEquipment === "Custom package"
      ? offerEquipmentCustom.trim()
      : offerEquipment;
  const offerCurrency = useMemo(
    () =>
      offerSalaryCountry.trim()
        ? getCurrencyForCountry(offerSalaryCountry.trim())
        : undefined,
    [offerSalaryCountry],
  );
  const autoOfferSubject = useMemo(
    () => buildOfferEmailSubject({ jobTitle }),
    [jobTitle],
  );

  // Defer heavy HTML rebuild so keystrokes stay responsive.
  const deferredPreviewInput = useDeferredValue({
    salary: offerSalary,
    salaryCurrencySymbol: offerCurrency?.symbol,
    startDate: offerStartDate,
    frequency: offerSalaryFrequency,
    pto: offerPto,
    equipment: resolvedOfferEquipment,
    perks: offerPerkLabels,
    responsibilities: offerResponsibilities,
    senderName: offerSenderName,
    senderPosition: offerSenderPosition,
  });

  const autoOfferPreviewBody = useMemo(
    () =>
      buildOfferEmailHtml({
        toName: candidateName || "Candidate",
        jobTitle: jobTitle || "Role",
        salary: deferredPreviewInput.salary,
        salaryCurrencySymbol: deferredPreviewInput.salaryCurrencySymbol,
        startDate: deferredPreviewInput.startDate,
        frequency: deferredPreviewInput.frequency,
        pto: deferredPreviewInput.pto,
        equipment: deferredPreviewInput.equipment,
        perks: deferredPreviewInput.perks,
        responsibilities: deferredPreviewInput.responsibilities,
        companyName,
        senderName: deferredPreviewInput.senderName || undefined,
        senderPosition: deferredPreviewInput.senderPosition || undefined,
        logoVariant,
      }),
    [candidateName, companyName, deferredPreviewInput, jobTitle, logoVariant],
  );

  const handleSendOffer = useCallback(async () => {
    setOfferSendError(null);
    if (candidateId == null) {
      setOfferSendError("Candidate ID is missing.");
      return;
    }
    if (jobId == null) {
      setOfferSendError("Job ID is missing.");
      return;
    }
    if (!createdByUserId) {
      setOfferSendError("User ID is missing.");
      return;
    }
    const salaryAmount = Number.parseFloat(offerSalary);
    // Build from current form state (not deferred preview) so send is never stale.
    const finalOfferHtml = normalizeOfferHtmlLogoForEmail(
      buildOfferEmailHtml({
        toName: candidateName || "Candidate",
        jobTitle: jobTitle || "Role",
        salary: offerSalary,
        salaryCurrencySymbol: offerCurrency?.symbol,
        startDate: offerStartDate,
        frequency: offerSalaryFrequency,
        pto: offerPto,
        equipment: resolvedOfferEquipment,
        perks: offerPerkLabels,
        responsibilities: offerResponsibilities,
        companyName,
        senderName: offerSenderName || undefined,
        senderPosition: offerSenderPosition || undefined,
        logoVariant,
      }).trim(),
    );
    const nextErrors: Partial<Record<OfferValidationKey, string>> = {};
    if (!offerSalaryCountry.trim()) {
      nextErrors.salaryCountry = "Salary country is required.";
    }
    if (!Number.isFinite(salaryAmount) || salaryAmount <= 0) {
      nextErrors.salaryAmount = "Please enter a valid salary amount.";
    }
    if (!offerStartDate) {
      nextErrors.startDate = "Start date is required.";
    }
    if (!offerPto.trim()) {
      nextErrors.pto = "PTO is required.";
    }
    if (!resolvedOfferEquipment.trim()) {
      nextErrors.equipment = "Equipment is required.";
    }
    if (!offerSenderName.trim()) {
      nextErrors.senderName = "Your name is required.";
    }
    if (offerPerkLabels.length === 0) {
      nextErrors.perks = "Please select at least one perk.";
    }
    if (!offerResponsibilities.trim()) {
      nextErrors.emailBody = "Email body is required.";
    }
    if (!finalOfferHtml) {
      nextErrors.preview = "Offer preview content is required.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setOfferValidationErrors(nextErrors);
      const firstInvalidKey: OfferValidationKey[] = [
        "salaryCountry",
        "salaryAmount",
        "startDate",
        "pto",
        "equipment",
        "senderName",
        "perks",
        "emailBody",
        "preview",
      ];
      const target = firstInvalidKey.find((k) => nextErrors[k]);
      if (target) {
        offerFieldRefs.current[target]?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
      return;
    }

    setOfferSending(true);
    setOfferSendSuccess(false);
    setOfferValidationErrors({});
    try {
      await apiJson<unknown>("/offers", {
        method: "POST",
        body: JSON.stringify({
          candidate_id: candidateId,
          job_id: jobId,
          salary_amount: salaryAmount,
          currency: offerCurrency?.code ?? "",
          salary_frequency: offerSalaryFrequency,
          start_date: offerStartDate,
          pto: offerPto || "",
          equipment: resolvedOfferEquipment || "",
          perks: offerPerkLabels,
          responsibilities: offerResponsibilities.trim(),
          email_subject: autoOfferSubject,
          email_body: finalOfferHtml,
          created_by: createdByUserId,
        }),
      });
      setOfferSendSuccess(true);
      onClose();
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: string }).message)
          : "Failed to send offer";
      setOfferSendError(msg);
    } finally {
      setOfferSending(false);
    }
  }, [
    autoOfferSubject,
    candidateId,
    candidateName,
    companyName,
    createdByUserId,
    jobId,
    jobTitle,
    logoVariant,
    offerCurrency?.code,
    offerCurrency?.symbol,
    offerPerkLabels,
    offerPto,
    offerResponsibilities,
    offerSalary,
    offerSalaryCountry,
    offerSalaryFrequency,
    offerSenderName,
    offerSenderPosition,
    offerStartDate,
    onClose,
    resolvedOfferEquipment,
  ]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create offer"
      description={`For ${candidateName || "candidate"} - ${jobTitle}`}
      contentClassName="offer-modal max-w-5xl"
      surface="form"
      bodyClassName="overflow-hidden !p-0"
      footer={
        <div className="flex w-full flex-col gap-2">
          {offerSendError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {offerSendError}
            </div>
          ) : null}
          {offerSendSuccess ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Offer sent successfully.
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => void handleSendOffer()}
              disabled={offerSending}
            >
              {offerSending ? "Sending…" : "Send offer"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="max-h-[72vh] space-y-4 overflow-y-auto px-[1.375rem] py-5 pr-[calc(1.375rem+4px)]">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="form-panel space-y-5">
            <section>
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Compensation & dates
              </div>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div
                  className="sm:col-span-2"
                  ref={(el) => {
                    offerFieldRefs.current.salaryCountry = el;
                    offerFieldRefs.current.salaryAmount = el;
                  }}
                >
                  <label className="form-field-label">
                    Salary <span className="text-rose-500">*</span>
                  </label>
                  <div className="mt-1 flex flex-wrap items-stretch gap-2">
                    <Select
                      value={offerSalaryCountry}
                      onChange={(e) => {
                        setOfferSalaryCountry(e.target.value);
                        clearOfferValidationError("salaryCountry");
                      }}
                      className={cn(
                        "h-10 min-w-[min(100%,10rem)] flex-[1_1_10rem] sm:max-w-[220px]",
                        offerValidationErrors.salaryCountry &&
                          "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                      )}
                    >
                      <option value="">Country</option>
                      {LATIN_AMERICAN_COUNTRIES.map((c) => {
                        const iso = getCountryCode(c);
                        const flag = iso ? isoToFlagEmoji(iso) : "";
                        return (
                          <option key={c} value={c}>
                            {flag ? `${flag} ` : ""}
                            {c}
                          </option>
                        );
                      })}
                    </Select>
                    <div
                      className={cn(
                        "offer-salary-group flex min-w-[min(100%,8rem)] min-h-[2.5rem] flex-[2_1_12rem] items-stretch overflow-hidden",
                        offerValidationErrors.salaryAmount &&
                          "offer-salary-group--error",
                      )}
                    >
                      <span
                        className="offer-salary-group__prefix"
                        title={
                          offerCurrency?.code
                            ? `${offerCurrency.code} (${offerCurrency.symbol})`
                            : undefined
                        }
                      >
                        {offerCurrency?.symbol ?? "—"}
                      </span>
                      <Input
                        type="number"
                        value={offerSalary}
                        onChange={(e) => {
                          setOfferSalary(e.target.value);
                          clearOfferValidationError("salaryAmount");
                        }}
                        placeholder="Amount"
                        className="min-w-0 flex-1 rounded-none border-0 shadow-none focus:ring-0"
                      />
                    </div>
                    <Select
                      value={offerSalaryFrequency}
                      className="h-10 min-w-[min(100%,8rem)] flex-[0_1_8rem] sm:flex-none sm:w-32"
                      onChange={(e) => setOfferSalaryFrequency(e.target.value)}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                      <option value="weekly">Weekly</option>
                    </Select>
                  </div>
                  {offerValidationErrors.salaryCountry ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.salaryCountry}
                    </p>
                  ) : null}
                  {offerValidationErrors.salaryAmount ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.salaryAmount}
                    </p>
                  ) : null}
                </div>
                <div
                  ref={(el) => {
                    offerFieldRefs.current.startDate = el;
                  }}
                >
                  <label className="form-field-label">
                    Start date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={offerStartDate}
                    onChange={(e) => {
                      setOfferStartDate(e.target.value);
                      clearOfferValidationError("startDate");
                    }}
                    className={cn(
                      "mt-1",
                      offerValidationErrors.startDate &&
                        "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                    )}
                  />
                  {offerValidationErrors.startDate ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.startDate}
                    </p>
                  ) : null}
                </div>
                <div
                  ref={(el) => {
                    offerFieldRefs.current.pto = el;
                  }}
                >
                  <label className="form-field-label">
                    PTO <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={offerPto}
                    onChange={(e) => {
                      setOfferPto(e.target.value);
                      clearOfferValidationError("pto");
                    }}
                    className={cn(
                      "mt-1",
                      offerValidationErrors.pto &&
                        "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                    )}
                  >
                    <option value="">Select</option>
                    <option value="20 days">20 days</option>
                    <option value="25 days">25 days</option>
                    <option value="Flexible PTO">Flexible PTO</option>
                  </Select>
                  {offerValidationErrors.pto ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.pto}
                    </p>
                  ) : null}
                </div>
                <div
                  ref={(el) => {
                    offerFieldRefs.current.equipment = el;
                  }}
                >
                  <label className="form-field-label">
                    Equipment <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={offerEquipment}
                    onChange={(e) => {
                      setOfferEquipment(e.target.value);
                      clearOfferValidationError("equipment");
                      if (e.target.value !== "Custom package") {
                        setOfferEquipmentCustom("");
                      }
                    }}
                    className={cn(
                      "mt-1",
                      offerValidationErrors.equipment &&
                        "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                    )}
                  >
                    <option value="">Select</option>
                    <option value="Laptop + Monitor">Laptop + Monitor</option>
                    <option value="Laptop only">Laptop only</option>
                    <option value="Custom package">Custom package</option>
                  </Select>
                  {offerEquipment === "Custom package" ? (
                    <Input
                      className="mt-2"
                      value={offerEquipmentCustom}
                      onChange={(e) => {
                        setOfferEquipmentCustom(e.target.value);
                        clearOfferValidationError("equipment");
                      }}
                      placeholder="Enter custom equipment details"
                    />
                  ) : null}
                  {offerValidationErrors.equipment ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.equipment}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="border-t border-[var(--border)] pt-5">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Sender details
              </div>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div
                  ref={(el) => {
                    offerFieldRefs.current.senderName = el;
                  }}
                >
                  <label className="form-field-label">
                    Your name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={offerSenderName}
                    onChange={(e) => {
                      setOfferSenderName(e.target.value);
                      clearOfferValidationError("senderName");
                    }}
                    placeholder="Enter your name"
                    className={cn(
                      "mt-1",
                      offerValidationErrors.senderName &&
                        "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                    )}
                  />
                  {offerValidationErrors.senderName ? (
                    <p className="mt-1 text-xs text-rose-600">
                      {offerValidationErrors.senderName}
                    </p>
                  ) : null}
                </div>
                <div>
                  <label className="form-field-label">Your position</label>
                  <Input
                    value={offerSenderPosition}
                    onChange={(e) => setOfferSenderPosition(e.target.value)}
                    placeholder="Enter your position"
                    className="mt-1"
                  />
                </div>
              </div>
            </section>

            <section
              className="border-t border-[var(--border)] pt-5"
              ref={(el) => {
                offerFieldRefs.current.perks = el;
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Perks <span className="text-rose-500">*</span>
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Click to toggle
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {OFFER_PERKS.map((p) => {
                  const on = offerPerks.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setOfferPerks((prev) => {
                          const next = prev.includes(p.id)
                            ? prev.filter((x) => x !== p.id)
                            : [...prev, p.id];
                          if (next.length > 0) {
                            clearOfferValidationError("perks");
                          }
                          return next;
                        })
                      }
                      className={cn(
                        "offer-perk-chip",
                        on && "offer-perk-chip--active",
                      )}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              {offerValidationErrors.perks ? (
                <p className="mt-2 text-xs text-rose-600">
                  {offerValidationErrors.perks}
                </p>
              ) : null}
            </section>

            <section
              className="border-t border-[var(--border)] pt-5"
              ref={(el) => {
                offerFieldRefs.current.emailBody = el;
              }}
            >
              <label className="form-field-label">
                Email body <span className="text-rose-500">*</span>
              </label>
              <Textarea
                value={offerResponsibilities}
                onChange={(e) => {
                  setOfferResponsibilities(e.target.value);
                  clearOfferValidationError("emailBody");
                }}
                placeholder="Write the custom email body content…"
                rows={6}
                className={cn(
                  "mt-2",
                  offerValidationErrors.emailBody &&
                    "border-rose-300 focus:border-rose-400 focus:ring-rose-200",
                )}
              />
              {offerValidationErrors.emailBody ? (
                <p className="mt-1 text-xs text-rose-600">
                  {offerValidationErrors.emailBody}
                </p>
              ) : null}
            </section>
          </div>

          <div className="form-panel lg:sticky lg:top-0 lg:self-start">
            <div className="form-field-label uppercase tracking-wide">
              Offer preview
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              Live preview of the offer letter that will be sent.
            </div>
            <OfferLetterPreview
              html={autoOfferPreviewBody}
              hasError={Boolean(offerValidationErrors.preview)}
              previewRef={(el) => {
                offerFieldRefs.current.preview = el;
              }}
            />
            {offerValidationErrors.preview ? (
              <p className="mt-1 text-xs text-rose-600">
                {offerValidationErrors.preview}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
