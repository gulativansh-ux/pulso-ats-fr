import {
  BRAND_ICON_HTML_HEIGHT,
  BRAND_LOGO_ASPECT,
  BRAND_LOGO_LAYOUT,
  BRAND_NAME,
  BRAND_TAGLINE,
  brandEmailLogoUrl,
  brandLogoAlt,
  brandLogoSrc,
  brandLogoUsesInvert,
  type BrandLogoVariant,
} from '../../config/brandConfig'

export { BRAND_LOGO_ASPECT, type BrandLogoVariant }

/** Matches LogoMark: dark logo on light UI, light/inverted logo on dark UI. */
export function brandLogoInlineStyle(variant: BrandLogoVariant): string {
  const base =
    'max-height:26px;width:auto;display:block;margin-bottom:12px;object-fit:contain;'
  if (variant === 'light' || !brandLogoUsesInvert(variant)) return base
  return `${base}filter:brightness(0) invert(1);`
}

export function brandLogoImgHtml(variant: BrandLogoVariant): string {
  if (BRAND_LOGO_LAYOUT === 'icon-text') {
    return brandWordmarkImgHtml(variant)
  }
  const alt = brandLogoAlt()
  return `<p><img src="${brandLogoSrc(variant)}" alt="${alt}" data-brand-logo class="brand-email-logo" style="${brandLogoInlineStyle(variant)}" /></p>`
}

function brandWordmarkTextHtml(variant: BrandLogoVariant): string {
  const color = variant === 'light' ? '#10306e' : '#f7f6f3'
  const subColor = variant === 'light' ? '#6c6a63' : 'rgba(247,246,243,0.6)'
  const font = "var(--font-brand,'IBM Plex Sans',Helvetica,Arial,sans-serif)"
  const name = `<span class="brand-wordmark__text" style="font-family:${font};font-size:29px;font-weight:600;letter-spacing:-0.02em;line-height:1.1;white-space:nowrap;color:${color}">${BRAND_NAME}</span>`
  if (!BRAND_TAGLINE) return name
  const sub = `<span class="brand-wordmark__sub" style="font-family:${font};font-size:10px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;line-height:1.2;white-space:nowrap;color:${subColor}">${BRAND_TAGLINE}</span>`
  return `<span class="brand-wordmark__lockup" style="display:inline-flex;flex-direction:column;gap:1px;">${name}${sub}</span>`
}

function brandWordmarkImgHtml(
  variant: BrandLogoVariant,
  options?: { absolute?: boolean },
): string {
  const height = BRAND_ICON_HTML_HEIGHT
  const src = options?.absolute
    ? brandEmailLogoUrl('light')
    : brandLogoSrc(variant)
  const color = variant === 'light' || options?.absolute ? '#10306e' : '#f7f6f3'
  const subColor =
    variant === 'light' || options?.absolute ? '#6c6a63' : 'rgba(247,246,243,0.6)'
  const alt = brandLogoAlt()

  if (options?.absolute) {
    // Table layout: Outlook/Gmail ignore flex. PNG: they also ignore SVG.
    return `<table role="presentation" class="brand-wordmark" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border-collapse:collapse;"><tr><td style="vertical-align:middle;padding:0 11px 0 0;"><img src="${src}" alt="${alt}" data-brand-logo class="brand-wordmark__icon" width="${height}" height="${height}" style="display:block;border:0;outline:none;text-decoration:none;width:${height}px;height:${height}px;" /></td><td style="vertical-align:middle;font-family:'IBM Plex Sans',Helvetica,Arial,sans-serif;color:${color};"><div style="font-size:29px;font-weight:600;letter-spacing:-0.02em;line-height:1.1;white-space:nowrap;">${BRAND_NAME}</div>${
      BRAND_TAGLINE
        ? `<div style="font-size:10px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;line-height:1.2;white-space:nowrap;color:${subColor};">${BRAND_TAGLINE}</div>`
        : ''
    }</td></tr></table>`
  }

  return `<p class="brand-wordmark" style="margin:0 0 14px;display:flex;align-items:center;gap:11px;line-height:1;"><img src="${src}" alt="" data-brand-logo class="brand-wordmark__icon" width="${height}" height="${height}" style="display:block;width:${height}px;height:${height}px;object-fit:contain;flex-shrink:0;" />${brandWordmarkTextHtml(variant)}</p>`
}

const BRAND_WORDMARK_HTML_PATTERN =
  /<(?:p|table) class="brand-wordmark"[^>]*>[\s\S]*?<\/(?:p|table)>/gi

/** Sent emails use a white background — always use the light-bg, email-safe logo. */
export function normalizeOfferHtmlLogoForEmail(html: string): string {
  if (BRAND_LOGO_LAYOUT === 'icon-text') {
    const lightBrand = brandWordmarkImgHtml('light', { absolute: true })
    return html.replace(BRAND_WORDMARK_HTML_PATTERN, lightBrand)
  }
  const alt = brandLogoAlt()
  const lightImg = `<img src="${brandEmailLogoUrl('light')}" alt="${alt}" data-brand-logo class="brand-email-logo" style="${brandLogoInlineStyle('light')}" />`
  const logoPattern =
    /<img[^>]*(?:data-brand-logo|class="brand-email-logo"|class="upstart-brand-logo")[^>]*>/gi
  const legacyAltPattern = new RegExp(
    `<img[^>]*alt="${alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`,
    'gi',
  )
  return html
    .replace(logoPattern, lightImg)
    .replace(legacyAltPattern, lightImg)
    .replace(/<img[^>]*alt="Upstart AEC logo"[^>]*>/gi, lightImg)
}
