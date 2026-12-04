import {
  BRAND_LOGO_ASPECT,
  BRAND_LOGO_LAYOUT,
  BRAND_NAME,
  brandLogoSrc,
  brandLogoUsesInvert,
} from '../../config/brandConfig'
import { BrandWordmark } from './BrandWordmark'
import { cn } from '../../ui/cn'

type LogoMarkProps = {
  size?: number
  /** Full width of container (e.g. sidebar). */
  fluid?: boolean
  className?: string
  /** `light` = dark logo on light backgrounds; default inverts or swaps for dark UI. */
  variant?: 'gradient' | 'mono' | 'light'
  crossOrigin?: 'anonymous' | 'use-credentials'
}

export function LogoMark({
  size = 32,
  fluid = false,
  className,
  variant = 'gradient',
  crossOrigin,
}: LogoMarkProps) {
  const onLightBackground = variant === 'light'
  const logoVariant = onLightBackground ? 'light' : 'dark'

  if (BRAND_LOGO_LAYOUT === 'icon-text') {
    const wordmarkSize = fluid ? 'fluid' : size <= 24 ? 'sm' : size <= 30 ? 'md' : 'lg'
    const wordmarkVariant = onLightBackground ? 'light' : 'dark'
    return (
      <BrandWordmark
        size={wordmarkSize}
        variant={wordmarkVariant}
        className={className}
      />
    )
  }

  return (
    <img
      src={brandLogoSrc(logoVariant)}
      alt={BRAND_NAME}
      crossOrigin={crossOrigin}
      data-brand-logo
      className={cn('brand-logo', fluid && 'brand-logo--fluid', className)}
      width={fluid ? undefined : Math.round(size * BRAND_LOGO_ASPECT)}
      height={fluid ? undefined : size}
      style={{
        ...(fluid
          ? {}
          : {
              height: size,
              width: 'auto',
            }),
        maxWidth: '100%',
        objectFit: 'contain',
        display: 'block',
        filter:
          onLightBackground || !brandLogoUsesInvert(logoVariant)
            ? undefined
            : 'brightness(0) invert(1)',
      }}
    />
  )
}
