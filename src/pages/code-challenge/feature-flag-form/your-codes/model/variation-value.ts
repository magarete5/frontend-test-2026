import type { FlagType, JsonValue } from './types'

export type ParsedVariationValue =
  | { ok: true; value: JsonValue }
  | { ok: false; message: string }

/** A decimal number as a person writes it. Rules out `0x1F`, which `Number` reads as 31. */
const DECIMAL_NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/

/** `JSON.parse` turns `1e999` into Infinity, which is then written as `null`. */
function hasUnstorableNumber(value: unknown): boolean {
  if (typeof value === 'number') return !Number.isFinite(value)
  if (Array.isArray(value)) return value.some(hasUnstorableNumber)
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).some(hasUnstorableNumber)
  }
  return false
}

/** Parses the raw text of a variation according to the flag type. */
export function parseVariationValue(
  type: FlagType,
  raw: string,
): ParsedVariationValue {
  switch (type) {
    case 'boolean':
      if (raw === 'true') return { ok: true, value: true }
      if (raw === 'false') return { ok: true, value: false }
      return { ok: false, message: 'Choose true or false' }

    case 'string':
      return { ok: true, value: raw }

    case 'number': {
      const trimmed = raw.trim()
      const parsed = Number(trimmed)
      if (!DECIMAL_NUMBER_PATTERN.test(trimmed) || !Number.isFinite(parsed)) {
        return { ok: false, message: 'Enter a number, e.g. 42 or 0.5' }
      }
      if (Number.isInteger(parsed) && !Number.isSafeInteger(parsed)) {
        return {
          ok: false,
          message:
            'This number is too large to store exactly. Use a smaller number or a string flag.',
        }
      }
      return { ok: true, value: parsed }
    }

    case 'json': {
      if (raw.trim() === '') {
        return { ok: false, message: 'Enter JSON, e.g. {"limit": 10}' }
      }
      let value: JsonValue
      try {
        value = JSON.parse(raw) as JsonValue
      } catch {
        return {
          ok: false,
          message: 'This is not valid JSON. Check quotes, commas and brackets.',
        }
      }
      if (value === null) {
        return {
          ok: false,
          message: 'A variation cannot be null. Enter a value, e.g. {}',
        }
      }
      if (hasUnstorableNumber(value)) {
        return {
          ok: false,
          message: 'A number in this JSON is too large. Use a smaller number.',
        }
      }
      return { ok: true, value }
    }
  }
}

/** The kind of a JSON value, as a person would name it. */
export function describeJsonKind(value: JsonValue): string {
  if (Array.isArray(value)) return 'a list'
  if (value === null) return 'null'
  if (typeof value === 'object') return 'an object'
  return `a ${typeof value}`
}

/** A sensible starting value for the n-th variation of a flag type. */
export function defaultVariationValue(type: FlagType, index: number): string {
  switch (type) {
    case 'boolean':
      return index === 0 ? 'true' : 'false'
    case 'string':
      return ''
    case 'number':
      return String(index)
    case 'json':
      return '{}'
  }
}

/**
 * Keeps a value when it is still valid for the new flag type and falls back
 * to that type's default otherwise.
 */
export function coerceVariationValue(
  type: FlagType,
  raw: string,
  index: number,
): string {
  return parseVariationValue(type, raw).ok
    ? raw
    : defaultVariationValue(type, index)
}
