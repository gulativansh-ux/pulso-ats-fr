import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { checkLinkedInCookieValid } from "../api/linkedinCookies";
import { useAuth } from "../auth/AuthContext";
import { isCompanyScopedRole, type UserRole } from "../auth/types";

const COOKIE_VALIDATION_ENABLED =
  import.meta.env.VITE_ENABLE_LINKEDIN_COOKIE_VALIDATION === "true";

export type LinkedInCookieStatus = {
  expired: boolean;
  message: string | null;
};

type LinkedInCookieContextValue = {
  /** null until the first successful check for the current user */
  expired: boolean | null;
  message: string | null;
  loading: boolean;
  checked: boolean;
  /**
   * Fetches once per signed-in user; later calls reuse the cached result.
   * Pass `{ force: true }` to bypass the cache and hit the API again.
   */
  ensureChecked: (opts?: { force?: boolean }) => Promise<LinkedInCookieStatus>;
  /** Always hits the API and refreshes the cached result. */
  recheck: () => Promise<LinkedInCookieStatus>;
};

const LinkedInCookieContext = createContext<LinkedInCookieContextValue | null>(
  null,
);

function shouldValidateLinkedInCookie(role: UserRole | undefined): boolean {
  if (!role) return false;
  // Company users do not use LinkedIn sourcing/messaging cookies.
  return !isCompanyScopedRole(role);
}

export function LinkedInCookieProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const userId = user?.id ?? null;
  const userRole = user?.role as UserRole | undefined;
  const validationEnabled =
    COOKIE_VALIDATION_ENABLED && shouldValidateLinkedInCookie(userRole);
  const [expired, setExpired] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const cacheRef = useRef<{ userId: string; status: LinkedInCookieStatus } | null>(
    null,
  );
  const inFlightRef = useRef<Promise<LinkedInCookieStatus> | null>(null);

  useEffect(() => {
    cacheRef.current = null;
    inFlightRef.current = null;
    setExpired(null);
    setMessage(null);
    setLoading(false);
    setChecked(false);
  }, [userId]);

  const ensureChecked = useCallback(async (opts?: {
    force?: boolean;
  }): Promise<LinkedInCookieStatus> => {
    if (!COOKIE_VALIDATION_ENABLED || !shouldValidateLinkedInCookie(userRole)) {
      const status: LinkedInCookieStatus = {
        expired: false,
        message: null,
      };
      setExpired(status.expired);
      setMessage(status.message);
      setChecked(true);
      return status;
    }

    if (!userId) {
      throw new Error("You must be signed in to validate LinkedIn cookies.");
    }

    if (!opts?.force && cacheRef.current?.userId === userId) {
      return cacheRef.current.status;
    }

    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    setLoading(true);
    const promise = (async () => {
      try {
        const result = await checkLinkedInCookieValid(userId);
        const status: LinkedInCookieStatus = {
          expired: result.expired,
          message: result.message ?? null,
        };
        cacheRef.current = { userId, status };
        setExpired(status.expired);
        setMessage(status.message);
        setChecked(true);
        return status;
      } finally {
        inFlightRef.current = null;
        setLoading(false);
      }
    })();
    inFlightRef.current = promise;
    return promise;
  }, [userId, userRole]);

  // Recheck on every page navigation so expiry is always up to date.
  useEffect(() => {
    if (!userId || !validationEnabled) return;
    void ensureChecked({ force: true }).catch(() => {
      // Leave previous status on failure; callers can retry via ensureChecked.
    });
  }, [ensureChecked, location.pathname, userId, validationEnabled]);

  const recheck = useCallback(() => ensureChecked({ force: true }), [ensureChecked]);

  const value = useMemo<LinkedInCookieContextValue>(
    () => ({
      expired,
      message,
      loading,
      checked,
      ensureChecked,
      recheck,
    }),
    [checked, ensureChecked, expired, loading, message, recheck],
  );

  return (
    <LinkedInCookieContext.Provider value={value}>
      {children}
    </LinkedInCookieContext.Provider>
  );
}

export function useLinkedInCookie() {
  const ctx = useContext(LinkedInCookieContext);
  if (!ctx) {
    // Public/share routes may render CandidateProfilePanel without the provider.
    return {
      expired: false,
      message: null,
      loading: false,
      checked: true,
      ensureChecked: async () => ({ expired: false, message: null }),
      recheck: async () => ({ expired: false, message: null }),
    } satisfies LinkedInCookieContextValue;
  }
  return ctx;
}
