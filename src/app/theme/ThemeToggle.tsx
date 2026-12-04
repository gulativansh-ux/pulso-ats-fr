import { Moon, Sun } from 'lucide-react'
import { useTheme } from './ThemeContext'
import { cn } from '../ui/cn'

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const isLight = theme === 'light'

  return (
    <button
      type="button"
      className={cn('page-header-theme-toggle', className)}
      onClick={toggleTheme}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      title={isLight ? 'Dark mode' : 'Light mode'}
    >
      {isLight ? (
        <Moon size={18} strokeWidth={2.25} stroke="#0f172a" color="#0f172a" aria-hidden />
      ) : (
        <Sun size={18} strokeWidth={2.25} stroke="#f8fafc" color="#f8fafc" aria-hidden />
      )}
    </button>
  )
}
