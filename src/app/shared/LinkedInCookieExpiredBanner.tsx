import { useLinkedInCookie } from "./LinkedInCookieContext";

type LinkedInCookieExpiredBannerProps = {
  /** When false, banner is hidden even if cookies are expired. */
  enabled?: boolean;
};

export function LinkedInCookieExpiredBanner({
  enabled = true,
}: LinkedInCookieExpiredBannerProps) {
  const { expired, message } = useLinkedInCookie();

  if (!enabled || expired !== true) return null;

  const detail = message?.trim();

  return (
    <div className="linkedin-cookie-page-banner" role="alert">
      <p className="linkedin-cookie-page-banner__title">
        LinkedIn cookies expired
      </p>
      <p className="linkedin-cookie-page-banner__text">
        Update your LinkedIn cookie from the extension to continue sourcing and
        messaging.
        {detail ? ` ${detail}` : null}
      </p>
    </div>
  );
}
