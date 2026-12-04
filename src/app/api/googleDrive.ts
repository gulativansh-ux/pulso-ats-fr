/**
 * The recruiter's own Google Drive sign-in, for importing interviews from Drive.
 *
 * Google Identity Services gives the browser a short-lived (about an hour) access
 * token; it is kept in memory only and sent to ats-be on each Drive request, which
 * calls Drive as the recruiter. Nothing is stored, so a page reload asks again.
 */

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
/** Treat the token as expired a minute early, so it does not lapse mid-request. */
const EXPIRY_MARGIN_MS = 60_000
/** Must match SIGN_IN_REQUIRED in ats-be app/services/drive_interviews.py. */
const SIGN_IN_REQUIRED = 'Sign in to Google Drive to continue'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''

type TokenResponse = {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

type TokenClient = { requestAccessToken: (overrides?: { prompt?: string }) => void }

type GoogleOAuth2 = {
  initTokenClient: (config: {
    client_id: string
    scope: string
    callback: (resp: TokenResponse) => void
    error_callback?: (err: { type?: string; message?: string }) => void
  }) => TokenClient
  hasGrantedAllScopes: (resp: TokenResponse, scope: string) => boolean
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } }
  }
}

let token: { value: string; expiresAt: number } | null = null
let gisLoading: Promise<GoogleOAuth2> | null = null

export function isDriveSignInConfigured(): boolean {
  return CLIENT_ID !== ''
}

/** Loads Google's sign-in script once. Called when the modal opens, so the click does not wait. */
export function loadGoogleSignIn(): Promise<GoogleOAuth2> {
  const ready = window.google?.accounts?.oauth2
  if (ready) return Promise.resolve(ready)
  if (!gisLoading) {
    gisLoading = new Promise<GoogleOAuth2>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GIS_SCRIPT_URL
      script.async = true
      script.onload = () => {
        const oauth2 = window.google?.accounts?.oauth2
        if (oauth2) resolve(oauth2)
        else reject(new Error('Google sign-in did not load'))
      }
      script.onerror = () => reject(new Error('Could not load Google sign-in'))
      document.head.appendChild(script)
    }).catch((e: unknown) => {
      gisLoading = null // let the next attempt retry
      throw e
    })
  }
  return gisLoading
}

/** The current token, or null when the recruiter has not signed in or it expired. */
export function getDriveToken(): string | null {
  if (token && Date.now() < token.expiresAt) return token.value
  token = null
  return null
}

export function clearDriveToken(): void {
  token = null
}

/**
 * Opens Google's popup. Call it from a click: browsers block popups that are not.
 * `chooseAccount` lets the recruiter switch between their personal and work account.
 */
export async function signInToDrive(chooseAccount = false): Promise<string> {
  if (!CLIENT_ID) throw new Error('Google sign-in is not configured')
  const oauth2 = await loadGoogleSignIn()
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || 'Google sign-in failed'))
          return
        }
        // Google's consent screen lets the recruiter untick Drive access.
        if (!oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) {
          reject(new Error('Allow access to Google Drive to import from it'))
          return
        }
        token = {
          value: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in ?? 3600) * 1000 - EXPIRY_MARGIN_MS,
        }
        resolve(resp.access_token)
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.type === 'popup_closed' || err.type === 'popup_failed_to_open'
              ? 'Google sign-in was closed before it finished'
              : err.message || 'Google sign-in failed',
          ),
        )
      },
    })
    client.requestAccessToken(chooseAccount ? { prompt: 'select_account' } : { prompt: '' })
  })
}

/** Headers for an ats-be Drive request; empty when signed out (ats-be then asks to sign in). */
export function driveHeaders(): Record<string, string> {
  const value = getDriveToken()
  return value ? { 'X-Google-Access-Token': value } : {}
}

/** True when ats-be refused a Drive request because the Google sign-in is missing or expired. */
export function isDriveSignInError(e: unknown): boolean {
  const err = e as { status?: number; details?: { detail?: unknown } } | null
  return err?.status === 403 && err.details?.detail === SIGN_IN_REQUIRED
}
