function env(key: keyof ImportMetaEnv): string | undefined {
  const value = import.meta.env[key]
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function envNumber(key: keyof ImportMetaEnv, fallback: number): number {
  const raw = env(key)
  if (!raw) return fallback
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

const DEFAULT_LOGO_URL =
  'https://i0.wp.com/upstartaec.com/wp-content/uploads/2025/03/Upstart-AEC-Logo-Black.png?fit=800%2C112&ssl=1'

export const BRAND_NAME = env('VITE_BRAND_NAME') ?? 'Upstart AEC'
/** Small line under the wordmark, e.g. "By ThinkSys". Empty hides it. */
export const BRAND_TAGLINE = env('VITE_BRAND_TAGLINE') ?? ''
export const APP_TITLE =
  env('VITE_APP_TITLE') ?? `${env('VITE_BRAND_NAME') ?? 'Upstart AEC'} ATS`
export const BRAND_LOGO_URL_LIGHT = env('VITE_BRAND_LOGO_URL') ?? DEFAULT_LOGO_URL
export const BRAND_LOGO_URL_DARK = env('VITE_BRAND_LOGO_URL_DARK') ?? ''
export const BRAND_LOGO_ASPECT = envNumber('VITE_BRAND_LOGO_ASPECT', 800 / 112)
export const FAVICON_URL = env('VITE_FAVICON_URL') ?? '/favicon.png'
/** Public HTTPS PNG for outbound emails. Gmail/Outlook do not render SVG. */
export const BRAND_EMAIL_LOGO_URL = env('VITE_BRAND_EMAIL_LOGO_URL') ?? ''
export const BRAND_EMAIL_LOGO_PATH = '/brand-email-logo.png'
export const APP_STORAGE_PREFIX = env('VITE_APP_STORAGE_PREFIX') ?? 'upstart_ats'

export type BrandLogoLayout = 'image' | 'icon-text'

/** `image` = full wordmark image; `icon-text` = small icon + brand name (Pulso-style). */
export const BRAND_LOGO_LAYOUT: BrandLogoLayout =
  env('VITE_BRAND_LOGO_LAYOUT') === 'icon-text' ? 'icon-text' : 'image'

export const BRAND_ICON_HTML_HEIGHT = envNumber('VITE_BRAND_ICON_HTML_HEIGHT', 44)

/** Login page logo sizing — override per brand in `.env`. */
export const BRAND_LOGIN_ICON_SIZE = envNumber(
  'VITE_BRAND_LOGIN_ICON_SIZE',
  BRAND_LOGO_LAYOUT === 'icon-text' ? 44 : 34,
)
export const BRAND_LOGIN_TEXT_SIZE = envNumber(
  'VITE_BRAND_LOGIN_TEXT_SIZE',
  BRAND_LOGO_LAYOUT === 'icon-text' ? 38 : 30,
)
export const BRAND_LOGIN_MARGIN_BOTTOM = envNumber(
  'VITE_BRAND_LOGIN_MARGIN_BOTTOM',
  BRAND_LOGO_LAYOUT === 'icon-text' ? 40 : 0,
)

export const THEME_STORAGE_KEY = `${APP_STORAGE_PREFIX}_theme_v1`
export const AUTH_USER_STORAGE_KEY = `${APP_STORAGE_PREFIX}_auth_user_v1`
export const ACCESS_TOKEN_STORAGE_KEY = `${APP_STORAGE_PREFIX}_access_token_v1`
export const REFRESH_TOKEN_STORAGE_KEY = `${APP_STORAGE_PREFIX}_refresh_token_v1`

export type BrandLogoVariant = 'light' | 'dark'

export function brandLogoAlt(): string {
  return `${BRAND_NAME} logo`
}

export function brandLogoSrc(variant: BrandLogoVariant): string {
  if (variant === 'dark' && BRAND_LOGO_URL_DARK) return BRAND_LOGO_URL_DARK
  return BRAND_LOGO_URL_LIGHT
}

/** Absolute URL for emails and exports (local paths get the current origin prepended). */
export function brandLogoAbsoluteUrl(variant: BrandLogoVariant = 'light'): string {
  return toAbsoluteAssetUrl(brandLogoSrc(variant))
}

function isSvgUrl(url: string): boolean {
  return /\.svg(\?|#|$)/i.test(url.trim())
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim())
}

function isLocalhostUrl(url: string): boolean {
  return /localhost|127\.0\.0\.1/i.test(url)
}

function toAbsoluteAssetUrl(src: string): string {
  const trimmed = src.trim()
  if (isHttpUrl(trimmed)) return trimmed
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`
  }
  return path
}

/**
 * Email-safe logo URL: public HTTPS PNG.
 * SVG and localhost paths break in Gmail/Outlook.
 */
export function brandEmailLogoUrl(variant: BrandLogoVariant = 'light'): string {
  const configured = BRAND_EMAIL_LOGO_URL.trim()
  if (configured && isHttpUrl(configured) && !isSvgUrl(configured) && !isLocalhostUrl(configured)) {
    return configured
  }

  const src = brandLogoSrc(variant)
  const emailSrc = isSvgUrl(src) ? BRAND_EMAIL_LOGO_PATH : src
  const absolute = toAbsoluteAssetUrl(emailSrc)
  if (isSvgUrl(absolute) || isLocalhostUrl(absolute)) {
    return toAbsoluteAssetUrl(BRAND_EMAIL_LOGO_PATH)
  }
  return absolute
}

/** When true, LogoMark inverts the light logo for dark UI instead of swapping URLs. */
export function brandLogoUsesInvert(variant: BrandLogoVariant): boolean {
  return variant !== 'light' && !BRAND_LOGO_URL_DARK
}
