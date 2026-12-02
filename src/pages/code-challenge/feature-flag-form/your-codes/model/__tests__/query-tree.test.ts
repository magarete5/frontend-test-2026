import { describe, expect, it } from 'vitest'

import {
  childrenSignature,
  findNode,
  moveNode,
  parseChildrenSignature,
} from '../query-tree'
import type { DropTarget } from '../query-tree'
import type { QueryCondition, QueryGroup, QueryNode } from '../types'

const condition = (id: string): QueryCondition => ({
  id,
  kind: 'condition',
  field: id,
  operator: 'eq',
  value: '1',
})
const group = (id: string, children: QueryNode[]): QueryGroup => ({
  id,
  kind: 'group',
  combinator: 'and',
  not: false,
  children,
})

// root[a, b, g1[c, g2[d]], empty[]]
const tree = () =>
  group('root', [
    condition('a'),
    condition('b'),
    group('g1', [condition('c'), group('g2', [condition('d')])]),
    group('empty', []),
  ])

const ids = (root: QueryGroup, groupId: string) => {
  const found = findNode(root, groupId)
  if (found?.node.kind !== 'group') throw new Error(`no group ${groupId}`)
  return found.node.children.map((child) => child.id)
}

const allIds = (node: QueryNode): string[] =>
  node.kind === 'group'
    ? [node.id, ...node.children.flatMap(allIds)]
    : [node.id]

describe('moveNode', () => {
  it('moves a node up within its group', () => {
    const next = moveNode(tree(), 'g1', { kind: 'node', id: 'a' })
    expect(ids(next, 'root')).toEqual(['g1', 'a', 'b', 'empty'])
  })

  it('moves a node past several siblings instead of swapping with the target', () => {
    const next = moveNode(tree(), 'a', { kind: 'node', id: 'g1' })
    expect(ids(next, 'root')).toEqual(['b', 'g1', 'a', 'empty'])
  })

  it('ignores `after` inside the same group: the node takes the target position', () => {
    const next = moveNode(tree(), 'a', { kind: 'node', id: 'b', after: true })
    expect(ids(next, 'root')).toEqual(['b', 'a', 'g1', 'empty'])
  })

  it('inserts after the hovered node when coming from another group', () => {
    const next = moveNode(tree(), 'a', { kind: 'node', id: 'c', after: true })
    expect(ids(next, 'g1')).toEqual(['c', 'a', 'g2'])
    expect(ids(next, 'root')).toEqual(['b', 'g1', 'empty'])
  })

  it('moves a node into an empty group', () => {
    const next = moveNode(tree(), 'd', { kind: 'group', id: 'empty' })
    expect(ids(next, 'empty')).toEqual(['d'])
    expect(ids(next, 'g2')).toEqual([])
  })

  it('moves a node to the end when dropped on the body of its own group', () => {
    const root = tree()
    const next = moveNode(root, 'a', { kind: 'group', id: 'root' })
    expect(ids(next, 'root')).toEqual(['b', 'g1', 'empty', 'a'])
    expect(moveNode(root, 'empty', { kind: 'group', id: 'root' })).toBe(root)
  })

  it('carries the children of a moved group along', () => {
    const next = moveNode(tree(), 'g2', { kind: 'node', id: 'a' })
    expect(ids(next, 'root')).toEqual(['g2', 'a', 'b', 'g1', 'empty'])
    expect(ids(next, 'g2')).toEqual(['d'])
    expect(ids(next, 'g1')).toEqual(['c'])
  })

  it('returns the same tree for a target that cannot take the node', () => {
    const root = tree()
    const impossible: DropTarget[] = [
      { kind: 'node', id: 'missing' },
      { kind: 'node', id: 'root' },
      { kind: 'group', id: 'missing' },
      { kind: 'group', id: 'b' },
      { kind: 'group', id: 'g1' },
    ]
    for (const target of impossible) {
      expect(moveNode(root, 'g1', target), JSON.stringify(target)).toBe(root)
    }
  })

  it('keeps the identity of branches the move does not touch', () => {
    const root = tree()
    // Reorder inside g1: its sibling group and its own nested group are untouched.
    const next = moveNode(root, 'c', { kind: 'node', id: 'g2' })
    expect(ids(next, 'g1')).toEqual(['g2', 'c'])
    expect(next.children[3]).toBe(root.children[3])
    expect(findNode(next, 'g2')?.node).toBe(findNode(root, 'g2')?.node)
  })

  it('never loses or duplicates a node, whatever is dropped wherever', () => {
    const root = tree()
    const everyId = allIds(root)
    const expected = [...everyId].sort()
    const targets: DropTarget[] = everyId.flatMap((id): DropTarget[] => [
      { kind: 'node', id },
      { kind: 'node', id, after: true },
      { kind: 'group', id },
    ])
    for (const activeId of everyId) {
      for (const target of targets) {
        const next = moveNode(root, activeId, target)
        expect(
          allIds(next).sort(),
          `${activeId} -> ${JSON.stringify(target)}`,
        ).toEqual(expected)
      }
    }
  })
})

describe('childrenSignature', () => {
  it('changes when children are reordered, added or change kind', () => {
    const a = condition('a')
    const b = condition('b')
    const base = childrenSignature([a, b])
    expect(childrenSignature([b, a])).not.toBe(base)
    expect(childrenSignature([a])).not.toBe(base)
    expect(childrenSignature([a, group('b', [])])).not.toBe(base)
    expect(childrenSignature([])).toBe('')
  })

  it('round-trips through parseChildrenSignature', () => {
    const children = [
      condition('condition_x1'),
      group('group_y2', [condition('z')]),
    ]
    expect(parseChildrenSignature(childrenSignature(children))).toEqual([
      { kind: 'condition', id: 'condition_x1' },
      { kind: 'group', id: 'group_y2' },
    ])
    expect(parseChildrenSignature(childrenSignature([]))).toEqual([])
  })
})
