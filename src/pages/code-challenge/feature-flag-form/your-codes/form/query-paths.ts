import { getBy } from '@tanstack/react-form'

import type {
  EditorFormValues,
  EditorState,
  QueryGroup,
  QueryNode,
} from '../model/types'
import type { FieldRename } from './revealed-fields'

/**
 * The bridge between the recursive query tree and TanStack Form field names.
 *
 * The form type is opaque below a rule's root group (see `EditorFormValues`),
 * so field names inside the tree cannot be checked by the compiler. Building
 * them here, and nowhere else, keeps every type assertion for the recursive
 * part of the form in this one file.
 */

type RuleQueryPath = `flags[${number}].targeting[${number}].query`

/** Path of a node anywhere in a rule's tree, e.g. `flags[0].targeting[0].query.children[2]`. */
export type QueryNodePath =
  | RuleQueryPath
  | `${RuleQueryPath}.children[${number}]${string}`

type ChildrenFieldName = `${RuleQueryPath}.children`
type NodeFieldName = `${RuleQueryPath}.children[${number}].${string}`

type NodeProperty = 'field' | 'operator' | 'value' | 'combinator' | 'not'

export const queryPaths = {
  /** Root group of a targeting rule. */
  rule: (flagIndex: number, ruleIndex: number): RuleQueryPath =>
    `flags[${flagIndex}].targeting[${ruleIndex}].query`,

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
  values: EditorFormValues,
  path: QueryNodePath,
): QueryGroup | undefined {
  return getBy(values, path) as QueryGroup | undefined
}

/** Path of every node of a tree, by node id. */
function collectPaths(
  node: QueryNode,
  path: string,
  paths = new Map<string, string>(),
): Map<string, string> {
  paths.set(node.id, path)
  if (node.kind === 'group') {
    node.children.forEach((child, index) =>
      collectPaths(child, `${path}.children[${index}]`, paths),
    )
  }
  return paths
}

/**
 * New field names after a node was dragged to another place in a rule's
 * tree. A node keeps its id wherever it goes, so the id is what links the
 * path a field had before the move to the path it has after it.
 */
export function renameAfterTreeMove(
  rootPath: QueryNodePath,
  before: QueryGroup,
  after: QueryGroup,
): FieldRename {
  const idByOldPath = new Map(
    [...collectPaths(before, rootPath)].map(([id, path]) => [path, id]),
  )
  const newPathById = collectPaths(after, rootPath)

  return (name) => {
    if (!name.startsWith(`${rootPath}.`)) return name
    // A field name is the path of its node plus one property.
    const split = name.lastIndexOf('.')
    const id = idByOldPath.get(name.slice(0, split))
    const newPath = id === undefined ? undefined : newPathById.get(id)
    return newPath === undefined ? null : `${newPath}${name.slice(split)}`
  }
}

/**
 * Views the form values as the domain model. The cast is safe because the
 * tree is only ever written through the factories in `model/defaults.ts`.
 */
export function toEditorState(values: EditorFormValues): EditorState {
  return values as EditorState
}
