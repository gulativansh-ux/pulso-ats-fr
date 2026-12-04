import { Button } from "../ui/Button";
import { Modal, ModalFooter } from "../ui/Modal";

type CookieExpiredModalProps = {
  open: boolean;
  message?: string | null;
  onClose: () => void;
  /** Job create flow: allow saving without sourcing start. */
  onCreateManually?: () => void;
  /**
   * `job` — sourcing / create-job copy (default when onCreateManually is set)
   * `messaging` — LinkedIn outreach send blocked until cookie is updated
   */
  variant?: "job" | "messaging";
};

export function CookieExpiredModal({
  open,
  message,
  onClose,
  onCreateManually,
  variant = onCreateManually ? "job" : "messaging",
}: CookieExpiredModalProps) {
  const isMessaging = variant === "messaging";

  return (
    <Modal
      open={open}
      title="LinkedIn cookie expired"
      description={
        message?.trim() ||
        (isMessaging
          ? "Your LinkedIn session cookie has expired. Update the cookie from the extension to continue."
          : "Your LinkedIn session cookie has expired. Update the cookie from the extension to enable automatic candidate sourcing, or create the job manually without starting sourcing.")
      }
      onClose={onClose}
      contentClassName="max-w-lg"
      surface="form"
      footer={
        <ModalFooter split={Boolean(onCreateManually)}>
          <Button type="button" variant="secondary" onClick={onClose}>
            {onCreateManually ? "Cancel" : "Close"}
          </Button>
          {onCreateManually ? (
            <Button type="button" onClick={onCreateManually}>
              Create manually
            </Button>
          ) : null}
        </ModalFooter>
      }
    >
      <div className="cookie-expired-banner cookie-expired-banner--lg">
        <p className="cookie-expired-banner__title">
          {isMessaging
            ? "LinkedIn actions need a valid cookie."
            : "Automatic LinkedIn sourcing needs a valid cookie."}
        </p>
        <p className="mt-2">
          Update the cookie from the extension
          {isMessaging ? (
            <> to continue.</>
          ) : (
            <>
              {" "}
              to restore sourcing, or{" "}
              <span className="font-medium text-[var(--text-primary)]">
                Create manually
              </span>{" "}
              to save the job without calling the sourcing start API.
            </>
          )}
        </p>
      </div>
    </Modal>
  );
}
