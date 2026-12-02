import { describe, expect, it } from 'vitest'

import { OPERATOR_IDS } from '../operators'
import { formatLiteral, parseList, serializeQuery } from '../query-serializer'
import { childrenSignature, findNode, moveNode } from '../query-tree'
import type { QueryCondition, QueryGroup, QueryNode } from '../types'
import { coerceVariationValue, parseVariationValue } from '../variation-value'

function condition(
  id: string,
  overrides: Partial<QueryCondition> = {},
): QueryCondition {
  return {
    id,
    kind: 'condition',
    field: id,
    operator: 'eq',
    value: '1',
    ...overrides,
  }
}

function group(
  id: string,
  children: QueryNode[],
  overrides: Partial<QueryGroup> = {},
): QueryGroup {
  return {
    id,
    kind: 'group',
    combinator: 'and',
    not: false,
    children,
    ...overrides,
  }
}

describe('serializeQuery', () => {
  it('serializes the example condition like expected.json', () => {
    const root = group('root', [
      condition('c', { field: 'group', value: 'beta' }),
    ])
    expect(serializeQuery(root)).toBe("group == 'beta'")
  })

  it('wraps nested groups in parentheses and keeps their own combinator', () => {
    const root = group('root', [
      condition('a', { field: 'group', value: 'beta' }),
      group(
        'g',
        [
          condition('b', { field: 'role', value: 'admin' }),
          condition('c', { field: 'age', operator: 'ge', value: '18' }),
        ],
        { combinator: 'or' },
      ),
    ])
    expect(serializeQuery(root)).toBe(
      "group == 'beta' and (role == 'admin' or age >= 18)",
    )
  })

  it('supports groups nested several levels deep and negation', () => {
    const root = group(
      'root',
      [
        group('g1', [
          condition('a', { field: 'a' }),
          group('g2', [condition('b', { field: 'b' })], { not: true }),
        ]),
        condition('c', { field: 'email', operator: 'ew', value: '@acme.io' }),
      ],
      { combinator: 'or' },
    )
    expect(serializeQuery(root)).toBe(
      "(a == 1 and not (b == 1)) or email ew '@acme.io'",
    )
  })

  it('handles list and presence operators', () => {
    const root = group('root', [
      condition('a', { field: 'plan', operator: 'in', value: 'pro, team ,' }),
      condition('b', { field: 'email', operator: 'pr', value: 'ignored' }),
    ])
    expect(serializeQuery(root)).toBe("plan in ['pro', 'team'] and email pr")
  })

  it('leaves out incomplete conditions and empty groups', () => {
    const root = group('root', [
      condition('a', { field: '  ' }),
      group('g', []),
      condition('b', { field: 'role', value: 'admin' }),
    ])
    expect(serializeQuery(root)).toBe("role == 'admin'")
  })

  it('formats literals by what was typed', () => {
    expect(formatLiteral('42')).toBe('42')
    expect(formatLiteral('-1.5')).toBe('-1.5')
    expect(formatLiteral('true')).toBe('true')
    expect(formatLiteral('"42"')).toBe("'42'")
    expect(formatLiteral("it's")).toBe("'it\\'s'")
  })
})

describe('moveNode', () => {
  const tree = () =>
    group('root', [
      condition('a'),
      condition('b'),
      group('g1', [condition('c'), group('g2', [condition('d')])]),
    ])

  const ids = (root: QueryGroup, groupId: string) => {
    const found = findNode(root, groupId)
    return found?.node.kind === 'group'
      ? found.node.children.map((child) => child.id)
      : []
  }

  it('reorders within the same group', () => {
    const next = moveNode(tree(), 'a', { kind: 'node', id: 'b' })
    expect(ids(next, 'root')).toEqual(['b', 'a', 'g1'])
  })

  it('moves a condition into another group at the hovered position', () => {
    const next = moveNode(tree(), 'a', { kind: 'node', id: 'c' })
    expect(ids(next, 'root')).toEqual(['b', 'g1'])
    expect(ids(next, 'g1')).toEqual(['a', 'c', 'g2'])
  })

  it('appends to a group when dropped on its body', () => {
    const next = moveNode(tree(), 'a', { kind: 'group', id: 'g2' })
    expect(ids(next, 'g2')).toEqual(['d', 'a'])
  })

  it('moves a nested node back out to the root', () => {
    const next = moveNode(tree(), 'd', { kind: 'node', id: 'a' })
    expect(ids(next, 'root')).toEqual(['d', 'a', 'b', 'g1'])
    expect(ids(next, 'g2')).toEqual([])
  })

  it('refuses to move a group into its own descendant', () => {
    const root = tree()
    expect(moveNode(root, 'g1', { kind: 'node', id: 'd' })).toBe(root)
    expect(moveNode(root, 'g1', { kind: 'group', id: 'g2' })).toBe(root)
  })

  it('returns the same tree when nothing changes', () => {
    const root = tree()
    expect(moveNode(root, 'a', { kind: 'node', id: 'a' })).toBe(root)
    expect(moveNode(root, 'missing', { kind: 'node', id: 'a' })).toBe(root)
    expect(moveNode(root, 'root', { kind: 'node', id: 'a' })).toBe(root)
  })

  it('does not mutate the original tree', () => {
    const root = tree()
    const before = JSON.stringify(root)
    moveNode(root, 'a', { kind: 'group', id: 'g2' })
    expect(JSON.stringify(root)).toBe(before)
  })

  it('describes structure, not content, in the signature', () => {
    const a = group('root', [condition('a', { value: 'x' }), group('g', [])])
    const b = group('root', [condition('a', { value: 'y' }), group('g', [])])
    expect(childrenSignature(a.children)).toBe(childrenSignature(b.children))
    expect(childrenSignature(a.children)).toBe('condition:a|group:g')
  })
})

describe('parseVariationValue', () => {
  it('parses each flag type', () => {
    expect(parseVariationValue('boolean', 'true')).toEqual({
      ok: true,
      value: true,
    })
    expect(parseVariationValue('string', '')).toEqual({ ok: true, value: '' })
    expect(parseVariationValue('number', ' 0.5 ')).toEqual({
      ok: true,
      value: 0.5,
    })
    expect(parseVariationValue('json', '{"limit":10}')).toEqual({
      ok: true,
      value: { limit: 10 },
    })
  })

  it('rejects values that do not fit the type', () => {
    expect(parseVariationValue('boolean', 'yes').ok).toBe(false)
    expect(parseVariationValue('number', 'abc').ok).toBe(false)
    expect(parseVariationValue('number', '').ok).toBe(false)
    expect(parseVariationValue('json', '{limit:10}').ok).toBe(false)
  })

  it('keeps a value across a type change only when it is still valid', () => {
    expect(coerceVariationValue('string', 'true', 0)).toBe('true')
    expect(coerceVariationValue('number', 'true', 1)).toBe('1')
    expect(coerceVariationValue('boolean', 'hello', 1)).toBe('false')
  })
})

describe('query literals and lists', () => {
  it('does not turn an identifier with leading zeros into a number', () => {
    expect(formatLiteral('00123')).toBe("'00123'")
    expect(formatLiteral('007')).toBe("'007'")
    expect(formatLiteral('0')).toBe('0')
    expect(formatLiteral('0.5')).toBe('0.5')
    expect(formatLiteral('10')).toBe('10')
  })

  it('keeps a comma that sits inside quotes', () => {
    expect(parseList('"a, b", c')).toEqual(['"a, b"', 'c'])
    expect(parseList("'x,y' ,, z ")).toEqual(["'x,y'", 'z'])
    expect(parseList(' , ')).toEqual([])

    const root = group('root', [
      condition('a', {
        field: 'city',
        operator: 'in',
        value: '"Paris, FR", Rome',
      }),
    ])
    expect(serializeQuery(root)).toBe("city in ['Paris, FR', 'Rome']")
  })

  it('writes the token of every operator', () => {
    const tokens = Object.fromEntries(
      OPERATOR_IDS.map((operator) => [
        operator,
        serializeQuery(
          group('root', [condition('a', { field: 'x', operator, value: '1' })]),
        ),
      ]),
    )
    expect(tokens).toEqual({
      eq: 'x == 1',
      ne: 'x != 1',
      lt: 'x < 1',
      le: 'x <= 1',
      gt: 'x > 1',
      ge: 'x >= 1',
      // Text operators only compare strings.
      co: "x co '1'",
      sw: "x sw '1'",
      ew: "x ew '1'",
      in: 'x in [1]',
      pr: 'x pr',
    })
  })
})
