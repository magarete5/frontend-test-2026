import { useMemo } from 'react'

/**
 * The same array for as long as its items stay the same, so whatever
 * subscribes to it re-renders when the content changes, not when a new
 * array with equal items is built. Items must not contain `|`.
 */
export function useStableList<T extends string>(items: readonly T[]): T[] {
  const key = items.join('|')
  return useMemo(() => (key === '' ? [] : (key.split('|') as T[])), [key])
}
