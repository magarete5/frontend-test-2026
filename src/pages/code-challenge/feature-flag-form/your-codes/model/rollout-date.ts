/**
 * Dates of a progressive rollout. The form keeps what a
 * `<input type="datetime-local">` holds (`2026-12-01T09:00`, local time); the
 * flag file needs an ISO 8601 timestamp in UTC.
 */

/** What `datetime-local` produces: a four-digit year, to the minute or second. */
const LOCAL_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/** The latest value the date control accepts; keeps the year at four digits. */
export const MAX_LOCAL_DATE_TIME = '9999-12-30T23:59'

/** The last year an ISO 8601 timestamp writes with four digits. */
const MAX_UTC_YEAR = 9999

/** Parses a local date-time value. Returns `null` when it is empty or invalid. */
export function parseLocalDateTime(value: string): Date | null {
  const text = value.trim()
  if (!LOCAL_DATE_TIME_PATTERN.test(text)) return null
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return null
  // West of UTC the last local hours of year 9999 are already year 10000 in
  // UTC, which `toISOString` writes as `+010000-...`: not a valid timestamp.
  return date.getUTCFullYear() > MAX_UTC_YEAR ? null : date
}

/** Converts a local date-time value to an ISO 8601 timestamp. */
export function toIsoTimestamp(value: string): string | null {
  return parseLocalDateTime(value)?.toISOString() ?? null
}

/** Formats a date the way `datetime-local` expects it, to the minute. */
export function toLocalDateTime(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
