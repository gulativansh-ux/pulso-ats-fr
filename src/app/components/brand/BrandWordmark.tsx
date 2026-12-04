import {
  BRAND_NAME,
  BRAND_TAGLINE,
  brandLogoSrc,
  brandLogoUsesInvert,
} from '../../config/brandConfig'
import { cn } from '../../ui/cn'

type BrandWordmarkProps = {
  size?: 'sm' | 'md' | 'lg' | 'fluid'
  variant?: 'light' | 'dark'
  className?: string
}

/**
 * Icon + stacked brand name and tagline, matching the pulsopeople.com nav lockup
 * (mark, `Pulso`, then a small uppercase `By ThinkSys` rule beneath).
 */
export function BrandWordmark({
  size = 'md',
  variant = 'dark',
  className,
}: BrandWordmarkProps) {
  const logoVariant = variant === 'light' ? 'light' : 'dark'

  return (
    <div
      className={cn(
        'brand-wordmark',
        `brand-wordmark--${size}`,
        variant === 'light' && 'brand-wordmark--light',
        className,
      )}
      aria-label={BRAND_TAGLINE ? `${BRAND_NAME} ${BRAND_TAGLINE}` : BRAND_NAME}
      role="img"
    >
      <img
        src={brandLogoSrc(logoVariant)}
        alt=""
        data-brand-logo
        className="brand-wordmark__icon"
        style={{
          filter:
            variant === 'light' || !brandLogoUsesInvert(logoVariant)
              ? undefined
              : 'brightness(0) invert(1)',
        }}
      />
      <span className="brand-wordmark__lockup" aria-hidden>
        <span className="brand-wordmark__text">{BRAND_NAME}</span>
        {BRAND_TAGLINE ? (
          <span className="brand-wordmark__sub">{BRAND_TAGLINE}</span>
        ) : null}
      </span>
    </div>
  )
}
