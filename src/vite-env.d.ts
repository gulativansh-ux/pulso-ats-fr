/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_CLARITY_PROJECT_ID?: string
  readonly VITE_AGENT_REST_URL?: string
  readonly VITE_AGENT_OUTREACH_URL?: string
  readonly VITE_ENABLE_LINKEDIN_COOKIE_VALIDATION?: string
  readonly VITE_BRAND_NAME?: string
  readonly VITE_BRAND_TAGLINE?: string
  readonly VITE_APP_TITLE?: string
  readonly VITE_BRAND_LOGO_URL?: string
  readonly VITE_BRAND_LOGO_URL_DARK?: string
  readonly VITE_BRAND_LOGO_ASPECT?: string
  readonly VITE_BRAND_LOGO_LAYOUT?: string
  readonly VITE_BRAND_ICON_HTML_HEIGHT?: string
  readonly VITE_BRAND_LOGIN_ICON_SIZE?: string
  readonly VITE_BRAND_LOGIN_TEXT_SIZE?: string
  readonly VITE_BRAND_LOGIN_MARGIN_BOTTOM?: string
  readonly VITE_FAVICON_URL?: string
  readonly VITE_BRAND_EMAIL_LOGO_URL?: string
  readonly VITE_APP_STORAGE_PREFIX?: string
  readonly VITE_APP_ENV?: string
  /** OAuth client id (Web application) for "Import from Drive" sign-in. Empty disables it. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
