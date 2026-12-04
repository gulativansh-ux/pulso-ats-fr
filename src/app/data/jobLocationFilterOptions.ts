import { getSortedLocationCountryKeys } from '../components/LocationSelector'

/**
 * Location filter options for the jobs list — aligned with `LocationSelector` / `locationData`
 * (same countries as job description).
 */
export function getJobLocationFilterOptions(): string[] {
  return getSortedLocationCountryKeys()
}
