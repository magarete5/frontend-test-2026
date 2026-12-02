import { getBy } from '@tanstack/react-form'

import type { EditorFormValues, ServeConfig } from '../model/types'

/**
 * Where a serve configuration lives in the form. A targeting rule and the
 * default rule hold the same structure at different paths, so the serve
 * editor takes the path instead of knowing which of the two it is editing.
 */
export type ServePath =
  | `flags[${number}].defaultRule`
  | `flags[${number}].targeting[${number}].serve`

/** The single-variation share a targeting rule has next to its serve config. */
export type RuleShareName = `flags[${number}].targeting[${number}].percentage`

export const servePaths = {
  defaultRule: (flagIndex: number): ServePath =>
    `flags[${flagIndex}].defaultRule`,

  rule: (flagIndex: number, ruleIndex: number): ServePath =>
    `flags[${flagIndex}].targeting[${ruleIndex}].serve`,

  ruleShare: (flagIndex: number, ruleIndex: number): RuleShareName =>
    `flags[${flagIndex}].targeting[${ruleIndex}].percentage`,
}

/** The two ends of a progressive rollout. */
export type RolloutStepKey = 'initial' | 'end'

export function getServe(
  values: EditorFormValues,
  path: ServePath,
): ServeConfig | undefined {
  return getBy(values, path) as ServeConfig | undefined
}
