const NUMERIC_INPUT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

/** Parse a number-field value. Scientific notation is expanded (`1e3` → 1000). */
export function parseUserNumber(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed || !NUMERIC_INPUT.test(trimmed)) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

/** Whole number only. `1e3` is 1000; `1.5` and `1e-1` are not integers. */
export function parseUserInteger(value: string): number | null {
  const n = parseUserNumber(value)
  if (n == null || !Number.isInteger(n)) return null
  return n
}

/** Decimal form without an exponent, so later parsers do not turn `1e3` into 1. */
export function formatUserNumber(n: number): string {
  if (Object.is(n, -0)) return "0"
  if (Number.isInteger(n)) return n.toFixed(0)
  return String(n)
}
