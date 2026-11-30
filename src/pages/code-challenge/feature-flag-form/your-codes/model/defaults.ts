import type {
  FeatureFlag,
  FlagType,
  QueryCondition,
  QueryGroup,
  TargetingRule,
  Variation,
} from './types'
import { defaultVariationValue } from './variation-value'

/**
 * Factories for every piece of form state. Components never build these
 * objects by hand, so the shape of the data is decided in one place.
 */

/** Ids only need to be unique within one editor session. */
export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}${random}`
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

export function createTargetingRule(variationId: string): TargetingRule {
  return {
    id: createId('rule'),
    name: '',
    query: createGroup(),
    variationId,
    percentage: 100,
  }
}

/**
 * The flag from the assignment's `expected.json`, used as the starting point
 * of the editor. Ids are fixed (not random) so the server render and the
 * client hydration produce identical markup.
 */
export function createExampleFlag(): FeatureFlag {
  return {
    name: 'my-new-feature',
    description: '',
    enabled: true,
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
        variationId: 'variation_on',
        percentage: 50,
      },
    ],
    defaultRule: { variationId: 'variation_off' },
  }
}
