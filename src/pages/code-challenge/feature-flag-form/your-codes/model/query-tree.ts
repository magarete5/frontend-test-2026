import type { QueryGroup, QueryNode } from './types'

/**
 * Pure, immutable operations on the targeting query tree. They carry the
 * drag and drop logic so it can be unit tested without rendering anything.
 */

export interface NodeLocation {
  node: QueryNode
  /** `null` when the node is the root group. */
  parent: QueryGroup | null
  index: number
}

export function findNode(root: QueryGroup, id: string): NodeLocation | null {
  if (root.id === id) return { node: root, parent: null, index: 0 }

  for (const [index, child] of root.children.entries()) {
    if (child.id === id) return { node: child, parent: root, index }
    if (child.kind === 'group') {
      const found = findNode(child, id)
      if (found) return found
    }
  }
  return null
}

export function containsNode(node: QueryNode, id: string): boolean {
  if (node.id === id) return true
  return (
    node.kind === 'group' &&
    node.children.some((child) => containsNode(child, id))
  )
}

/** Returns a copy of the tree with one group's children replaced. */
function updateChildren(
  group: QueryGroup,
  groupId: string,
  update: (children: QueryNode[]) => QueryNode[],
): QueryGroup {
  if (group.id === groupId) {
    return { ...group, children: update(group.children) }
  }

  const children = group.children.map((child) =>
    child.kind === 'group' ? updateChildren(child, groupId, update) : child,
  )
  // Untouched branches keep their identity, so unrelated subtrees stay equal.
  const changed = children.some(
    (child, index) => child !== group.children[index],
  )
  return changed ? { ...group, children } : group
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export type DropTarget =
  /**
   * Dropped onto another node. Within the same group the dragged node takes
   * that node's place; coming from another group it is inserted before the
   * node, or after it when `after` is set.
   */
  | { kind: 'node'; id: string; after?: boolean }
  /** Dropped onto a group's body: become its last child. */
  | { kind: 'group'; id: string }

/**
 * Moves a node somewhere else in the tree. Returns the same `root` reference
 * when the move is impossible or would not change anything.
 */
export function moveNode(
  root: QueryGroup,
  activeId: string,
  target: DropTarget,
): QueryGroup {
  const active = findNode(root, activeId)
  if (!active?.parent) return root
  const source = active.parent

  let destinationId: string
  let overIndex: number | null
  if (target.kind === 'group') {
    destinationId = target.id
    overIndex = null
  } else {
    const over = findNode(root, target.id)
    if (!over?.parent) return root
    destinationId = over.parent.id
    const crossesGroups = destinationId !== source.id
    overIndex = over.index + (crossesGroups && target.after ? 1 : 0)
  }

  // A group can never be moved into itself or one of its descendants.
  if (containsNode(active.node, destinationId)) return root
  const destination = findNode(root, destinationId)
  if (destination?.node.kind !== 'group') return root

  if (destinationId === source.id) {
    const to = overIndex ?? source.children.length - 1
    if (to === active.index) return root
    return updateChildren(root, destinationId, (children) =>
      moveItem(children, active.index, to),
    )
  }

  const detached = updateChildren(root, source.id, (children) =>
    children.filter((child) => child.id !== activeId),
  )
  return updateChildren(detached, destinationId, (children) => {
    const next = [...children]
    next.splice(overIndex ?? next.length, 0, active.node)
    return next
  })
}

/**
 * Structural fingerprint of a child list: ids and kinds, in order. Being a
 * string, it compares by value, so a component subscribed to it re-renders
 * when children are added, removed or reordered, but not when one is edited.
 */
export function childrenSignature(children: readonly QueryNode[]): string {
  return children.map((child) => `${child.kind}:${child.id}`).join('|')
}

export type ChildReference = Pick<QueryNode, 'id' | 'kind'>

export function parseChildrenSignature(signature: string): ChildReference[] {
  if (signature === '') return []
  return signature.split('|').map((entry) => {
    const separator = entry.indexOf(':')
    return {
      kind: entry.slice(0, separator) as QueryNode['kind'],
      id: entry.slice(separator + 1),
    }
  })
}
