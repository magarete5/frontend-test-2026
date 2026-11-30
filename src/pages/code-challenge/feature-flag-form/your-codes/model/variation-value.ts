import type { FlagType, JsonValue } from './types'

export type ParsedVariationValue =
  | { ok: true; value: JsonValue }
  | { ok: false; message: string }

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
      if (trimmed === '' || !Number.isFinite(parsed)) {
        return { ok: false, message: 'Enter a number, e.g. 42 or 0.5' }
      }
      return { ok: true, value: parsed }
    }

    case 'json':
      if (raw.trim() === '') {
        return { ok: false, message: 'Enter JSON, e.g. {"limit": 10}' }
      }
      try {
        return { ok: true, value: JSON.parse(raw) as JsonValue }
      } catch {
        return {
          ok: false,
          message: 'This is not valid JSON. Check quotes, commas and brackets.',
        }
      }
  }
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
