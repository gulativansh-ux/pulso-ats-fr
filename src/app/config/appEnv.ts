/**
 * Deployment environment, fixed at build time. Only the production build sets
 * VITE_APP_ENV=production; staging and local leave it empty.
 */
export const IS_PRODUCTION =
  (import.meta.env.VITE_APP_ENV ?? '').trim().toLowerCase() === 'production'
