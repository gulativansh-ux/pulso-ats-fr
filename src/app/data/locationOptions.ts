import { LATIN_AMERICAN_COUNTRIES } from './latinAmericanCountries'

/** Remote / hybrid first, then Latin American countries only. */
export const LOCATION_SELECT_OPTIONS: string[] = [
  'Remote',
  'Hybrid',
  ...LATIN_AMERICAN_COUNTRIES,
]
