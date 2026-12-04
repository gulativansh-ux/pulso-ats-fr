import { parseUserNumber } from "./numericInput";

/** Returns an error message when max salary is less than min; otherwise null. */
export function getSalaryRangeError(
  min: string,
  max: string,
): string | null {
  const minNum = parseUserNumber(min)
  const maxNum = parseUserNumber(max)
  if (minNum == null || maxNum == null) return null

  if (maxNum < minNum) {
    return 'Maximum salary must be greater than or equal to minimum salary'
  }
  return null
}

export const SALARY_POSITIVE_ERROR = 'Salary must be greater than 0.'

/** Blank is valid. A filled amount must be greater than 0. `1e3` is 1000. */
export function getSalaryAmountError(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const amount = parseUserNumber(trimmed)
  if (amount == null || amount <= 0) return SALARY_POSITIVE_ERROR
  return null
}
