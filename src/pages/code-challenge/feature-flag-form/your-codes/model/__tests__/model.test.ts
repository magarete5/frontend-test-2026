import { describe, expect, it } from 'vitest'

import { createExampleFlag } from '../defaults'
import { buildFlagFile, flagFileSchema, getFlagFileJsonSchema } from '../output'
import { formatLiteral, serializeQuery } from '../query-serializer'
import { childrenSignature, findNode, moveNode } from '../query-tree'
import { featureFlagSchema } from '../schema'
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

function issuesOf(value: unknown): Record<string, string> {
  const result = featureFlagSchema.safeParse(value)
  if (result.success) return {}
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  )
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

describe('buildFlagFile', () => {
  it('reproduces expected.json for the example flag', () => {
    expect(buildFlagFile(createExampleFlag())).toEqual({
      flags: {
        'my-new-feature': {
          variations: { on: true, off: false },
          targeting: [
            { query: "group == 'beta'", percentage: 50, variation: 'on' },
          ],
          defaultRule: { variation: 'off' },
        },
      },
    })
  })

  it('keeps the key order of expected.json', () => {
    const output = buildFlagFile(createExampleFlag())
    const flag = output.flags['my-new-feature']
    expect(Object.keys(flag)).toEqual([
      'variations',
      'targeting',
      'defaultRule',
    ])
    expect(Object.keys(flag.targeting?.[0] ?? {})).toEqual([
      'query',
      'percentage',
      'variation',
    ])
  })

  it('adds optional keys only when they carry information', () => {
    const flag = createExampleFlag()
    flag.enabled = false
    flag.description = ' Beta rollout '
    flag.targeting[0].name = 'Beta users'
    const output = buildFlagFile(flag).flags['my-new-feature']
    expect(output.disable).toBe(true)
    expect(output.metadata).toEqual({ description: 'Beta rollout' })
    expect(output.targeting?.[0].name).toBe('Beta users')
  })

  it('omits targeting when there are no rules', () => {
    const flag = createExampleFlag()
    flag.targeting = []
    expect(buildFlagFile(flag).flags['my-new-feature']).toEqual({
      variations: { on: true, off: false },
      defaultRule: { variation: 'off' },
    })
  })

  it('types variation values by flag type', () => {
    const flag = createExampleFlag()
    flag.type = 'json'
    flag.variations[0].value = '{"limit": 10}'
    flag.variations[1].value = '[1, 2]'
    expect(buildFlagFile(flag).flags['my-new-feature'].variations).toEqual({
      on: { limit: 10 },
      off: [1, 2],
    })
  })

  it('produces output that satisfies the published schema', () => {
    const output = buildFlagFile(createExampleFlag())
    expect(flagFileSchema.safeParse(output).success).toBe(true)
    expect(JSON.parse(getFlagFileJsonSchema())).toHaveProperty(
      'properties.flags',
    )
  })
})

describe('featureFlagSchema', () => {
  it('accepts the example flag', () => {
    expect(issuesOf(createExampleFlag())).toEqual({})
  })

  it('requires a flag name without spaces', () => {
    const flag = createExampleFlag()
    flag.name = ''
    expect(issuesOf(flag)).toEqual({ name: 'Flag name is required' })
    flag.name = 'my flag'
    expect(issuesOf(flag).name).toMatch(/without spaces/)
  })

  it('reports problems at any depth of the condition tree', () => {
    const flag = createExampleFlag()
    flag.targeting[0].query.children = [
      condition('a', { field: '' }),
      group('g1', [
        condition('b', { field: 'role', value: ' ' }),
        group('g2', []),
        condition('c', { field: 'plan', operator: 'in', value: ' , ' }),
      ]),
    ]
    expect(issuesOf(flag)).toEqual({
      'targeting.0.query.children.0.field':
        'Enter the user attribute to check, e.g. group',
      'targeting.0.query.children.1.children.0.value':
        'Enter a value to compare with',
      'targeting.0.query.children.1.children.1.children':
        'This group is empty. Add a condition or remove the group.',
      'targeting.0.query.children.1.children.2.value':
        'Enter one or more values separated by commas',
    })
  })

  it('does not require a value for the presence operator', () => {
    const flag = createExampleFlag()
    flag.targeting[0].query.children = [
      condition('a', { field: 'email', operator: 'pr', value: '' }),
    ]
    expect(issuesOf(flag)).toEqual({})
  })

  it('reports cross-field problems together with field problems', () => {
    const flag = createExampleFlag()
    flag.name = ''
    flag.type = 'number'
    flag.variations[1].name = 'on'
    flag.targeting[0].variationId = 'gone'
    flag.targeting[0].percentage = 150
    flag.defaultRule.variationId = ''
    const issues = issuesOf(flag)
    expect(Object.keys(issues).sort()).toEqual([
      'defaultRule.variationId',
      'name',
      'targeting.0.percentage',
      'targeting.0.variationId',
      'variations.0.value',
      'variations.1.name',
      'variations.1.value',
    ])
    expect(issues['variations.1.name']).toMatch(/already used/)
    expect(issues['targeting.0.percentage']).toBe(
      'Percentage cannot be above 100',
    )
  })

  it('rejects an empty percentage', () => {
    const flag = createExampleFlag()
    flag.targeting[0].percentage = Number.NaN
    expect(issuesOf(flag)).toEqual({
      'targeting.0.percentage': 'Enter a percentage between 0 and 100',
    })
  })

  it('requires at least one variation', () => {
    const flag = createExampleFlag()
    flag.variations = []
    expect(issuesOf(flag).variations).toMatch(/at least one variation/)
  })
})
