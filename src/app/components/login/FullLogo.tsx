import {
  BRAND_LOGO_LAYOUT,
  BRAND_LOGIN_ICON_SIZE,
  BRAND_LOGIN_MARGIN_BOTTOM,
  BRAND_LOGIN_TEXT_SIZE,
} from '../../config/brandConfig'
import { LogoMark } from '../brand/LogoMark'
import { cn } from '../../ui/cn'
import { useTheme } from '../../theme/ThemeContext'

type FullLogoProps = {
  mono?: boolean
}

export function FullLogo({ mono = false }: FullLogoProps) {
  const { theme } = useTheme()
  const variant = mono ? 'mono' : theme === 'light' ? 'light' : 'gradient'

  return (
    <div
      className={cn('login-brand', `login-brand--${BRAND_LOGO_LAYOUT}`)}
      style={{
        marginBottom: BRAND_LOGIN_MARGIN_BOTTOM,
        ...(BRAND_LOGO_LAYOUT === 'icon-text'
          ? ({
              '--brand-login-icon-size': `${BRAND_LOGIN_ICON_SIZE}px`,
              '--brand-login-text-size': `${BRAND_LOGIN_TEXT_SIZE}px`,
            } as React.CSSProperties)
          : {}),
      }}
    >
      <LogoMark fluid variant={variant} />
    </div>
  )
}
