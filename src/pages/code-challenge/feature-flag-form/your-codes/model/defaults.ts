import type {
  EditorState,
  FeatureFlag,
  FlagType,
  MetadataEntry,
  QueryCondition,
  QueryGroup,
  ServeConfig,
  ServeMode,
  TargetingRule,
  Variation,
} from './types'
import { toLocalDateTime } from './rollout-date'
import { defaultVariationValue } from './variation-value'

/**
 * Factories for every piece of form state. Components never build these
 * objects by hand, so the shape of the data is decided in one place.
 */

/** Ids only need to be unique within one editor session. */
function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}${random}`
}

/** A name that is not in `taken`: `base`, then `base-2`, `base-3`, ... */
function uniqueName(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base
  let suffix = 2
  while (taken.includes(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

export function createCondition(
  overrides: Partial<Omit<QueryCondition, 'kind'>> = {},
): QueryCondition {
  return {
    id: createId('condition'),
    kind: 'condition',
    field: '',
    operator: 'eq',
    value: '',
    ...overrides,
  }
}

export function createGroup(
  overrides: Partial<Omit<QueryGroup, 'kind'>> = {},
): QueryGroup {
  return {
    id: createId('group'),
    kind: 'group',
    combinator: 'and',
    not: false,
    children: [createCondition()],
    ...overrides,
  }
}

/** Creates the n-th variation with a name that is not taken yet. */
export function createVariation(
  type: FlagType,
  index: number,
  takenNames: readonly string[] = [],
): Variation {
  let suffix = index + 1
  while (takenNames.includes(`variation_${suffix}`)) suffix += 1

  return {
    id: createId('variation'),
    name: `variation_${suffix}`,
    value: defaultVariationValue(type, index),
  }
}

/** Splits 100% as evenly as whole numbers allow; the first ones get the rest. */
export function splitEvenly(ids: readonly string[]): Record<string, number> {
  if (ids.length === 0) return {}
  const share = Math.floor(100 / ids.length)
  const remainder = 100 - share * ids.length
  return Object.fromEntries(
    ids.map((id, index) => [id, share + (index < remainder ? 1 : 0)]),
  )
}

/**
 * A serve configuration that is valid in every mode except for the rollout
 * dates, which are filled in when the user picks a progressive rollout.
 */
function createServe(
  variationIds: readonly string[],
  variationId: string = variationIds.at(0) ?? '',
): ServeConfig {
  return {
    mode: 'variation',
    variationId,
    percentages: splitEvenly(variationIds),
    progressive: {
      initial: {
        variationId: variationIds.at(0) ?? '',
        percentage: 0,
        date: '',
      },
      end: {
        variationId: variationIds.at(-1) ?? '',
        percentage: 100,
        date: '',
      },
    },
  }
}

const DAY_IN_MS = 24 * 60 * 60 * 1000
const DEFAULT_ROLLOUT_DAYS = 7

/**
 * Switches a serve configuration to a rollout. Everything already entered is
 * kept, so going back and forth between the modes loses nothing; the only
 * thing filled in is the pair of dates a progressive rollout cannot do
 * without, the first time it is chosen.
 */
export function prepareRollout(
  serve: ServeConfig,
  mode: Exclude<ServeMode, 'variation'>,
  now: Date,
): ServeConfig {
  if (mode === 'percentage') return { ...serve, mode }

  const { initial, end } = serve.progressive
  const endDate = new Date(now.getTime() + DEFAULT_ROLLOUT_DAYS * DAY_IN_MS)
  return {
    ...serve,
    mode,
    progressive: {
      initial: { ...initial, date: initial.date || toLocalDateTime(now) },
      end: { ...end, date: end.date || toLocalDateTime(endDate) },
    },
  }
}

/**
 * A new rule is called "Rule N", like in the GO Feature Flag editor, with a
 * number no other rule of the flag uses.
 */
export function createTargetingRule(
  variationIds: readonly string[],
  takenNames: readonly string[] = [],
): TargetingRule {
  let number = takenNames.length + 1
  while (takenNames.includes(`Rule ${number}`)) number += 1

  return {
    id: createId('rule'),
    name: `Rule ${number}`,
    query: createGroup(),
    serve: createServe(variationIds),
    percentage: 100,
  }
}

export function createMetadataEntry(): MetadataEntry {
  return { id: createId('metadata'), key: '', value: '' }
}

/** A new boolean flag with the usual on/off pair, served `off` by default. */
export function createFlag(takenNames: readonly string[] = []): FeatureFlag {
  const on = { id: createId('variation'), name: 'on', value: 'true' }
  const off = { id: createId('variation'), name: 'off', value: 'false' }

  return {
    id: createId('flag'),
    name: uniqueName('new-flag', takenNames),
    description: '',
    enabled: true,
    trackEvents: true,
    version: '',
    type: 'boolean',
    variations: [on, off],
    targeting: [],
    defaultRule: createServe([on.id, off.id], off.id),
    metadata: [],
  }
}

/**
 * The flag from the assignment's `expected.json`, used as the starting point
 * of the editor. Ids are fixed (not random) so the server render and the
 * client hydration produce identical markup.
 */
export function createExampleFlag(): FeatureFlag {
  const variationIds = ['variation_on', 'variation_off']

  return {
    id: 'flag_example',
    name: 'my-new-feature',
    description: '',
    enabled: true,
    trackEvents: true,
    version: '',
    type: 'boolean',
    variations: [
      { id: 'variation_on', name: 'on', value: 'true' },
      { id: 'variation_off', name: 'off', value: 'false' },
    ],
    targeting: [
      {
        id: 'rule_beta',
        name: '',
        query: {
          id: 'group_beta_root',
          kind: 'group',
          combinator: 'and',
          not: false,
          children: [
            {
              id: 'condition_beta',
              kind: 'condition',
              field: 'group',
              operator: 'eq',
              value: 'beta',
            },
          ],
        },
        serve: createServe(variationIds, 'variation_on'),
        percentage: 50,
      },
    ],
    defaultRule: createServe(variationIds, 'variation_off'),
    metadata: [],
  }
}

export function createExampleState(): EditorState {
  return { flags: [createExampleFlag()] }
}
