/**
 * Percentages of a rollout. The schema and the rollout editor both need the
 * same answers (is this share valid, do the shares total 100), so the
 * arithmetic lives here once.
 */

/** Why a percentage is not usable, if it is not. */
export function percentageProblem(
  value: number | undefined,
): string | undefined {
  if (value === undefined || Number.isNaN(value)) {
    return 'Enter a percentage between 0 and 100'
  }
  if (value < 0) return 'Percentage cannot be below 0'
  if (value > 100) return 'Percentage cannot be above 100'
  return undefined
}

export interface ShareSummary {
  /** Sum of the usable shares, free of floating point noise. */
  total: number
  /** Ids of the variations whose share is missing or out of range. */
  invalidIds: string[]
  /** True when every share is usable and they total exactly 100. */
  isComplete: boolean
}

/**
 * Adds up a percentage rollout over the flag's current variations. A
 * variation added after the rollout was set up has no percentage yet. It is
 * reported as missing rather than counted as 0: a variation nobody is served
 * should be a decision, not a side effect.
 */
export function summarizeShares(
  percentages: Readonly<Record<string, number>>,
  variationIds: Iterable<string>,
): ShareSummary {
  let total = 0
  const invalidIds: string[] = []
  for (const id of variationIds) {
    const share = Object.hasOwn(percentages, id) ? percentages[id] : undefined
    if (share === undefined || percentageProblem(share)) invalidIds.push(id)
    else total += share
  }
  // 33.3 + 33.3 + 33.4 is 100.00000000000001 in floating point. Rounding far
  // below any precision a person would type removes that noise without
  // letting 99.9996 pass for 100.
  total = Math.round(total * 1e9) / 1e9
  return {
    total,
    invalidIds,
    isComplete: invalidIds.length === 0 && total === 100,
  }
}
