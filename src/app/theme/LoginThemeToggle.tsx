import { Moon, Sun } from 'lucide-react'
import { useTheme } from './ThemeContext'

/** High-contrast toggle for login (always sits over the dark art panel). */
export function LoginThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const isLight = theme === 'light'

  return (
    <button
      type="button"
      className="login-theme-toggle"
      onClick={toggleTheme}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      title={isLight ? 'Dark mode' : 'Light mode'}
    >
      {isLight ? (
        <Moon size={22} strokeWidth={2} stroke="#ffffff" color="#ffffff" aria-hidden />
      ) : (
        <Sun size={22} strokeWidth={2} stroke="#ffffff" color="#ffffff" aria-hidden />
      )}
    </button>
  )
}
