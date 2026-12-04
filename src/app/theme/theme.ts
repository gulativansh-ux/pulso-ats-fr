export type Theme = 'dark' | 'light'

import { THEME_STORAGE_KEY } from '../config/brandConfig'

export { THEME_STORAGE_KEY }

const THEME_CLASSES = ['theme-dark', 'theme-light', 'theme-light-content'] as const

export function getStoredTheme(): Theme {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'light' || raw === 'dark') return raw
  } catch {
    /* ignore */
  }
  return 'dark'
}

export function applyThemeToDocument(theme: Theme) {
  const root = document.documentElement
  root.classList.remove(...THEME_CLASSES)
  root.classList.add(theme === 'light' ? 'theme-light' : 'theme-dark')
  root.style.colorScheme = theme
}

export function initThemeFromStorage() {
  applyThemeToDocument(getStoredTheme())
}
