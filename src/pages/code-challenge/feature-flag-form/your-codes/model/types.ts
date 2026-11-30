import type { Combinator, OperatorId } from './operators'

export const FLAG_TYPES = ['boolean', 'string', 'number', 'json'] as const
export type FlagType = (typeof FLAG_TYPES)[number]

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }

/**
 * A value a flag can resolve to. `value` is kept as the raw text the user
 * typed and is parsed according to the flag type (see `variation-value.ts`),
 * so switching the flag type never loses what was typed.
 */
export interface Variation {
  id: string
  name: string
  value: string
}

/** Leaf of the targeting query tree: `<field> <operator> <value>`. */
export interface QueryCondition {
  id: string
  kind: 'condition'
  field: string
  operator: OperatorId
  value: string
}

/** Branch of the targeting query tree. Groups nest to any depth. */
export interface QueryGroup {
  id: string
  kind: 'group'
  combinator: Combinator
  /** Negates the whole group: `not (...)`. */
  not: boolean
  children: QueryNode[]
}

export type QueryNode = QueryCondition | QueryGroup

export interface TargetingRule {
  id: string
  name: string
  query: QueryGroup
  /** References `Variation.id`, so renaming a variation never breaks a rule. */
  variationId: string
  /** Share of matching users (0-100) that receive the variation. */
  percentage: number
}

export interface FeatureFlag {
  name: string
  description: string
  enabled: boolean
  type: FlagType
  variations: Variation[]
  targeting: TargetingRule[]
  defaultRule: { variationId: string }
}

/**
 * The shape TanStack Form sees.
 *
 * TanStack Form derives every possible field name from the form data type
 * (`DeepKeys`). An infinitely recursive type makes that derivation fail with
 * TS2589, so below the root group the tree is exposed as `unknown[]`. The
 * runtime data is still a full `QueryGroup`; `form/query-paths.ts` is the one
 * module that bridges the two views.
 */
export type QueryGroupFormValue = Omit<QueryGroup, 'children'> & {
  children: unknown[]
}

export type TargetingRuleFormValue = Omit<TargetingRule, 'query'> & {
  query: QueryGroupFormValue
}

export type FeatureFlagFormValues = Omit<FeatureFlag, 'targeting'> & {
  targeting: TargetingRuleFormValue[]
}
