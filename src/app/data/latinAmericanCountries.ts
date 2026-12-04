/**
 * Latin American countries used across country / location selects.
 * Aligned with job LocationSelector coverage (plus Chile for plain dropdowns).
 */
export const LATIN_AMERICAN_COUNTRIES: readonly string[] = [
  'Argentina',
  'Belize',
  'Bolivia',
  'Brazil',
  'Chile',
  'Colombia',
  'Costa Rica',
  'Cuba',
  'Dominican Republic',
  'Ecuador',
  'El Salvador',
  'Guatemala',
  'Guyana',
  'Haiti',
  'Honduras',
  'Mexico',
  'Nicaragua',
  'Panama',
  'Paraguay',
  'Peru',
  'Suriname',
  'Uruguay',
  'Venezuela',
] as const

const LATIN_AMERICAN_COUNTRY_SET = new Set(
  LATIN_AMERICAN_COUNTRIES.map((c) => c.toLowerCase()),
)

export function isLatinAmericanCountry(name: string): boolean {
  return LATIN_AMERICAN_COUNTRY_SET.has(name.trim().toLowerCase())
}
