import { cn } from '#/lib/utils'

/** Dot colors that identify variations, cycled by position. */
const VARIATION_COLORS = [
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-teal-500',
] as const

/**
 * The colored dot in front of a variation. The same variation gets the same
 * color wherever it is listed, which ties the rollout rows to the variations.
 */
export function VariationDot({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-2.5 size-3 shrink-0 rounded-full',
        VARIATION_COLORS[index % VARIATION_COLORS.length],
      )}
    />
  )
}
