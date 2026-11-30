import { getBy } from '@tanstack/react-form'

import type {
  FeatureFlag,
  FeatureFlagFormValues,
  QueryGroup,
} from '../model/types'

/**
 * The bridge between the recursive query tree and TanStack Form field names.
 *
 * The form type is opaque below a rule's root group (see
 * `FeatureFlagFormValues`), so field names inside the tree cannot be checked
 * by the compiler. Building them here, and nowhere else, keeps every type
 * assertion for the recursive part of the form in this one file.
 */

type RuleQueryPath = `targeting[${number}].query`

/** Path of a node anywhere in a rule's tree, e.g. `targeting[0].query.children[2]`. */
export type QueryNodePath =
  | RuleQueryPath
  | `${RuleQueryPath}.children[${number}]${string}`

type ChildrenFieldName = `${RuleQueryPath}.children`
type NodeFieldName = `${RuleQueryPath}.children[${number}].${string}`

type NodeProperty = 'field' | 'operator' | 'value' | 'combinator' | 'not'

export const queryPaths = {
  /** Root group of a targeting rule. */
  rule: (ruleIndex: number): RuleQueryPath => `targeting[${ruleIndex}].query`,

  /** The n-th child of a group. */
  child: (group: QueryNodePath, index: number): QueryNodePath =>
    `${group}.children[${index}]`,

  /** The array field holding a group's children. */
  children: (group: QueryNodePath) => `${group}.children` as ChildrenFieldName,

  /** A scalar field of a condition or group. */
  property: (node: QueryNodePath, property: NodeProperty) =>
    `${node}.${property}` as NodeFieldName,
}

/** Reads a group from the form values with its real, recursive type. */
export function getQueryGroup(
  values: FeatureFlagFormValues,
  path: QueryNodePath,
): QueryGroup | undefined {
  return getBy(values, path) as QueryGroup | undefined
}

/**
 * Views the form values as the domain model. The cast is safe because the
 * tree is only ever written through the factories in `model/defaults.ts`.
 */
export function toFeatureFlag(values: FeatureFlagFormValues): FeatureFlag {
  return values as FeatureFlag
}
