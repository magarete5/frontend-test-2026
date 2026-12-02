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
 * typed and is parsed according to the flag type (see `variation-value.ts`).
 * When the flag type changes, a value that still fits the new type is kept
 * and one that does not is replaced by that type's default
 * (`coerceVariationValue`).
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

/** The three ways GO Feature Flag can decide what to serve. */
export const SERVE_MODES = ['variation', 'percentage', 'progressive'] as const
export type ServeMode = (typeof SERVE_MODES)[number]

/** One end of a progressive rollout. */
export interface RolloutStep {
  variationId: string
  percentage: number
  /** Local date and time as typed into the control, e.g. `2026-12-01T09:00`. */
  date: string
}

/**
 * What a rule serves. The settings of every mode are kept side by side, so
 * switching the mode back and forth never loses what was entered. Only the
 * active mode is validated and written to the output.
 */
export interface ServeConfig {
  mode: ServeMode
  /** `variation` mode. References `Variation.id`, so renames never break it. */
  variationId: string
  /** `percentage` mode: variation id -> share of users (0-100). */
  percentages: Record<string, number>
  /** `progressive` mode: moves users from one variation to another over time. */
  progressive: { initial: RolloutStep; end: RolloutStep }
}

export interface TargetingRule {
  id: string
  name: string
  query: QueryGroup
  serve: ServeConfig
  /**
   * In `variation` mode: share of matching users (0-100) that receive the
   * variation, as in the assignment's `expected.json`.
   */
  percentage: number
}

export interface MetadataEntry {
  id: string
  key: string
  value: string
}

export interface FeatureFlag {
  id: string
  name: string
  description: string
  enabled: boolean
  trackEvents: boolean
  version: string
  type: FlagType
  variations: Variation[]
  targeting: TargetingRule[]
  defaultRule: ServeConfig
  metadata: MetadataEntry[]
}

/** Everything the editor holds: one or more flags that end up in one file. */
export interface EditorState {
  flags: FeatureFlag[]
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

export type FeatureFlagFormValue = Omit<FeatureFlag, 'targeting'> & {
  targeting: TargetingRuleFormValue[]
}

export interface EditorFormValues {
  flags: FeatureFlagFormValue[]
}
