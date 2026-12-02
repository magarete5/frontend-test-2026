import { describe, expect, it } from 'vitest'

import { createExampleFlag, createFlag, splitEvenly } from '../defaults'
import {
  buildFlag,
  buildFlagFile,
  flagFileSchema,
  getFlagFileJsonSchema,
} from '../output'
import type { FlagOutput } from '../output'
import { toIsoTimestamp, toLocalDateTime } from '../rollout-date'
import { editorSchema, featureFlagSchema } from '../schema'
import type { QueryCondition, QueryGroup } from '../types'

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

function emptyGroup(id: string): QueryGroup {
  return { id, kind: 'group', combinator: 'and', not: false, children: [] }
}

function toIssueMap(result: {
  success: boolean
  error?: { issues: { path: PropertyKey[]; message: string }[] }
}): Record<string, string> {
  if (result.success || !result.error) return {}
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  )
}

/** Problems of a single flag, keyed by path inside the flag. */
function issuesOf(flag: unknown): Record<string, string> {
  return toIssueMap(featureFlagSchema.safeParse(flag))
}

describe('buildFlagFile', () => {
  it('reproduces expected.json for the example flag', () => {
    expect(buildFlagFile({ flags: [createExampleFlag()] })).toEqual({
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
    const flag = buildFlag(createExampleFlag())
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
    flag.trackEvents = false
    flag.version = ' 1.2 '
    flag.description = ' Beta rollout '
    flag.metadata = [
      { id: 'm1', key: 'owner', value: 'growth team' },
      { id: 'm2', key: ' ', value: 'ignored' },
    ]
    flag.targeting[0].name = 'Beta users'

    const output = buildFlag(flag)
    expect(output.trackEvents).toBe(false)
    expect(output.disable).toBe(true)
    expect(output.version).toBe('1.2')
    expect(output.metadata).toEqual({
      description: 'Beta rollout',
      owner: 'growth team',
    })
    expect(output.targeting?.[0].name).toBe('Beta users')
  })

  it('omits targeting when there are no rules', () => {
    const flag = createExampleFlag()
    flag.targeting = []
    expect(buildFlag(flag)).toEqual({
      variations: { on: true, off: false },
      defaultRule: { variation: 'off' },
    })
  })

  it('types variation values by flag type', () => {
    const flag = createExampleFlag()
    flag.type = 'json'
    flag.variations[0].value = '{"limit": 10}'
    flag.variations[1].value = '[1, 2]'
    expect(buildFlag(flag).variations).toEqual({
      on: { limit: 10 },
      off: [1, 2],
    })
  })

  it('writes a percentage rollout as shares per variation', () => {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'percentage'
    flag.defaultRule.percentages = { variation_on: 20, variation_off: 80 }
    flag.targeting[0].serve.mode = 'percentage'
    flag.targeting[0].serve.percentages = {
      variation_on: 70,
      variation_off: 30,
    }

    const output = buildFlag(flag)
    expect(output.defaultRule).toEqual({ percentage: { on: 20, off: 80 } })
    // The single-variation share of the rule is not written in this mode.
    expect(output.targeting?.[0]).toEqual({
      query: "group == 'beta'",
      percentage: { on: 70, off: 30 },
    })
  })

  it('writes a progressive rollout with ISO timestamps', () => {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'progressive'
    flag.defaultRule.progressive = {
      initial: {
        variationId: 'variation_off',
        percentage: 0,
        date: '2026-12-01T09:00',
      },
      end: {
        variationId: 'variation_on',
        percentage: 100,
        date: '2026-12-10T09:00',
      },
    }

    // The tests run in a fixed time zone (see vitest.config.ts): 09:00 in
    // New York in December is 14:00 UTC. Writing the local time as if it
    // were UTC would produce 09:00Z and fail here on every machine.
    expect(buildFlag(flag).defaultRule).toEqual({
      progressiveRollout: {
        initial: {
          variation: 'off',
          percentage: 0,
          date: '2026-12-01T14:00:00.000Z',
        },
        end: {
          variation: 'on',
          percentage: 100,
          date: '2026-12-10T14:00:00.000Z',
        },
      },
    })
  })

  it('writes every flag under its own name', () => {
    const second = createFlag(['my-new-feature'])
    second.name = 'dark-mode'
    const output = buildFlagFile({ flags: [createExampleFlag(), second] })

    expect(Object.keys(output.flags)).toEqual(['my-new-feature', 'dark-mode'])
    expect(output.flags['dark-mode']).toEqual({
      variations: { on: true, off: false },
      defaultRule: { variation: 'off' },
    })
  })

  it('produces output that satisfies the published schema', () => {
    const flag = createExampleFlag()
    flag.trackEvents = false
    flag.targeting[0].serve.mode = 'percentage'
    flag.defaultRule.mode = 'progressive'
    flag.defaultRule.progressive.initial.date = '2026-12-01T09:00'
    flag.defaultRule.progressive.end.date = '2026-12-10T09:00'

    const output = buildFlagFile({ flags: [flag] })
    expect(flagFileSchema.safeParse(output).success).toBe(true)
    expect(JSON.parse(getFlagFileJsonSchema())).toHaveProperty(
      'properties.flags',
    )
  })
})

describe('rollout dates', () => {
  it('converts a local date-time to an ISO timestamp and back', () => {
    const iso = toIsoTimestamp('2026-12-01T09:30')
    expect(iso).toBe('2026-12-01T14:30:00.000Z')
    expect(toLocalDateTime(new Date(iso ?? ''))).toBe('2026-12-01T09:30')
  })

  it('rejects empty and malformed values', () => {
    expect(toIsoTimestamp('')).toBeNull()
    expect(toIsoTimestamp('next week')).toBeNull()
    // A year with five digits is a typing slip, not a date.
    expect(toIsoTimestamp('20261-12-01T09:00')).toBeNull()
  })
})

describe('defaults', () => {
  it('splits 100% evenly and gives the remainder to the first variations', () => {
    expect(splitEvenly(['a', 'b'])).toEqual({ a: 50, b: 50 })
    expect(splitEvenly(['a', 'b', 'c'])).toEqual({ a: 34, b: 33, c: 33 })
    expect(splitEvenly([])).toEqual({})
  })

  it('creates a valid new flag with a name that is not taken', () => {
    const flag = createFlag(['new-flag', 'new-flag-2'])
    expect(flag.name).toBe('new-flag-3')
    expect(issuesOf(flag)).toEqual({})
  })
})

describe('featureFlagSchema', () => {
  it('accepts the example flag', () => {
    expect(issuesOf(createExampleFlag())).toEqual({})
  })

  it('requires a flag name without spaces', () => {
    const flag = createExampleFlag()
    flag.name = ''
    expect(issuesOf(flag)).toEqual({
      name: 'Enter a flag name, e.g. my-new-feature',
    })
    flag.name = 'my flag'
    expect(issuesOf(flag).name).toMatch(/without spaces/)
  })

  it('reports problems at any depth of the condition tree', () => {
    const flag = createExampleFlag()
    flag.targeting[0].query.children = [
      condition('a', { field: '' }),
      {
        ...emptyGroup('g1'),
        children: [
          condition('b', { field: 'role', value: ' ' }),
          emptyGroup('g2'),
          condition('c', { field: 'plan', operator: 'in', value: ' , ' }),
        ],
      },
    ]
    expect(issuesOf(flag)).toEqual({
      'targeting.0.query.children.0.field':
        'Enter the user attribute to check, e.g. group',
      'targeting.0.query.children.1.children.0.value':
        'Enter a value to compare with',
      'targeting.0.query.children.1.children.1.children':
        'This group is empty. Add a condition to it.',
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
    flag.targeting[0].serve.variationId = 'gone'
    flag.targeting[0].percentage = 150
    flag.defaultRule.variationId = ''
    const issues = issuesOf(flag)
    expect(Object.keys(issues).sort()).toEqual([
      'defaultRule.variationId',
      'name',
      'targeting.0.percentage',
      'targeting.0.serve.variationId',
      // Both variations called "on" are reported, so the message shows on
      // whichever of them the user is editing.
      'variations.0.name',
      'variations.0.value',
      'variations.1.name',
      'variations.1.value',
    ])
    expect(issues['variations.0.name']).toMatch(/used more than once/)
    expect(issues['variations.1.name']).toMatch(/used more than once/)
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

  it('requires the shares of a percentage rollout to add up to 100', () => {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'percentage'
    flag.defaultRule.percentages = { variation_on: 30, variation_off: 50 }
    expect(issuesOf(flag)).toEqual({
      'defaultRule.percentages':
        'The percentages add up to 80%. They must total 100%.',
    })

    flag.defaultRule.percentages = { variation_on: 30, variation_off: 70 }
    expect(issuesOf(flag)).toEqual({})
  })

  it('reports an invalid share on its own input, not on the total', () => {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'percentage'
    flag.defaultRule.percentages = {
      variation_on: Number.NaN,
      variation_off: 120,
    }
    expect(issuesOf(flag)).toEqual({
      'defaultRule.percentages.variation_on':
        'Enter a percentage between 0 and 100',
      'defaultRule.percentages.variation_off': 'Percentage cannot be above 100',
    })
  })

  it('asks for the percentage of a variation that has none yet', () => {
    // A variation added after the rollout was set up. Counting it as 0 would
    // pass validation and serve it to nobody without anyone deciding so.
    const flag = createExampleFlag()
    flag.variations.push({ id: 'variation_new', name: 'maybe', value: 'true' })
    flag.defaultRule.mode = 'percentage'
    expect(issuesOf(flag)).toEqual({
      'defaultRule.percentages.variation_new':
        'Enter a percentage between 0 and 100',
    })

    flag.defaultRule.percentages.variation_new = 0
    expect(issuesOf(flag)).toEqual({})
    expect(buildFlag(flag).defaultRule).toEqual({
      percentage: { on: 50, off: 50, maybe: 0 },
    })
  })

  it('validates only the serve mode that is in use', () => {
    const flag = createExampleFlag()
    // Leftovers from other modes: an emptied share and missing dates.
    flag.targeting[0].serve.percentages = { variation_on: Number.NaN }
    flag.targeting[0].serve.progressive.initial.date = ''
    expect(issuesOf(flag)).toEqual({})

    // In a rollout mode the single-variation share is not checked either.
    flag.targeting[0].serve = {
      ...flag.targeting[0].serve,
      mode: 'percentage',
      percentages: { variation_on: 50, variation_off: 50 },
    }
    flag.targeting[0].percentage = Number.NaN
    expect(issuesOf(flag)).toEqual({})
  })

  it('validates a progressive rollout', () => {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'progressive'
    expect(issuesOf(flag)).toEqual({
      'defaultRule.progressive.initial.date': 'Choose a date and time',
      'defaultRule.progressive.end.date': 'Choose a date and time',
    })

    flag.defaultRule.progressive.initial.date = '2026-12-10T09:00'
    flag.defaultRule.progressive.end.date = '2026-12-01T09:00'
    flag.defaultRule.progressive.end.variationId = 'gone'
    flag.defaultRule.progressive.end.percentage = 101
    expect(issuesOf(flag)).toEqual({
      'defaultRule.progressive.end.variationId': 'Choose a variation',
      'defaultRule.progressive.end.percentage':
        'Percentage cannot be above 100',
      'defaultRule.progressive.end.date':
        'The rollout must end after it starts. Choose a later date.',
    })
  })

  it('validates metadata keys', () => {
    const flag = createExampleFlag()
    flag.metadata = [
      { id: 'm1', key: 'owner', value: 'a' },
      { id: 'm2', key: '', value: 'b' },
      { id: 'm3', key: 'owner', value: 'c' },
      { id: 'm4', key: 'description', value: 'd' },
    ]
    expect(issuesOf(flag)).toEqual({
      'metadata.0.key':
        '"owner" is used more than once. Metadata keys must be unique.',
      'metadata.1.key': 'Enter a key, e.g. owner',
      'metadata.2.key':
        '"owner" is used more than once. Metadata keys must be unique.',
      'metadata.3.key':
        'This key is reserved. Use the Description field instead.',
    })
  })
})

describe('editorSchema', () => {
  it('accepts several valid flags', () => {
    const state = {
      flags: [createExampleFlag(), createFlag(['my-new-feature'])],
    }
    expect(toIssueMap(editorSchema.safeParse(state))).toEqual({})
  })

  it('requires flag names to be unique, alongside problems inside a flag', () => {
    const duplicate = createExampleFlag()
    duplicate.id = 'flag_copy'
    duplicate.variations[0].name = ''
    const state = { flags: [createExampleFlag(), duplicate] }

    expect(toIssueMap(editorSchema.safeParse(state))).toEqual({
      'flags.1.variations.0.name': 'Enter a variation name, e.g. on',
      'flags.0.name':
        '"my-new-feature" is used more than once. Flag names must be unique.',
      'flags.1.name':
        '"my-new-feature" is used more than once. Flag names must be unique.',
    })
  })
})

describe('names that are special in JavaScript', () => {
  it('keeps a flag and a variation called __proto__', () => {
    const flag = createExampleFlag()
    flag.name = '__proto__'
    flag.variations[0].name = '__proto__'
    flag.defaultRule.mode = 'percentage'

    expect(issuesOf(flag)).toEqual({})
    const output = JSON.parse(
      JSON.stringify(buildFlagFile({ flags: [flag] })),
    ) as { flags: Record<string, FlagOutput> }

    expect(Object.keys(output.flags)).toEqual(['__proto__'])
    const built = output.flags['__proto__']
    expect(Object.keys(built.variations)).toEqual(['__proto__', 'off'])
    expect(built.targeting?.[0].variation).toBe('__proto__')
    expect(Object.keys(built.defaultRule.percentage ?? {})).toEqual([
      '__proto__',
      'off',
    ])
  })

  it('keeps a metadata key called __proto__', () => {
    const flag = createExampleFlag()
    flag.metadata = [{ id: 'm1', key: '__proto__', value: 'x' }]
    const output = JSON.parse(JSON.stringify(buildFlag(flag))) as FlagOutput
    expect(Object.keys(output.metadata ?? {})).toEqual(['__proto__'])
  })
})

describe('published schema', () => {
  it('accepts null inside a JSON variation', () => {
    const flag = createExampleFlag()
    flag.type = 'json'
    flag.variations[0].value = '{"limit": 10}'
    flag.variations[1].value = '{"limit": null}'

    expect(issuesOf(flag)).toEqual({})
    const output = buildFlagFile({ flags: [flag] })
    expect(output.flags['my-new-feature'].variations).toEqual({
      on: { limit: 10 },
      off: { limit: null },
    })
    expect(flagFileSchema.parse(output)).toEqual(output)
  })

  it('describes every key the builder writes', () => {
    // `z.object` drops keys it does not know, so parsing a file that uses
    // every feature and getting the same file back proves the published
    // schema names each of them.
    const flag = createExampleFlag()
    flag.enabled = false
    flag.trackEvents = false
    flag.version = '1.0.0'
    flag.description = 'Example'
    flag.metadata = [{ id: 'm1', key: 'owner', value: 'growth' }]
    flag.targeting[0].name = 'beta users'
    const rollout = createExampleFlag().targeting[0]
    rollout.id = 'rule_rollout'
    rollout.serve.mode = 'percentage'
    const progressive = createExampleFlag().targeting[0]
    progressive.id = 'rule_progressive'
    progressive.serve.mode = 'progressive'
    progressive.serve.progressive.initial.date = '2026-12-01T09:00'
    progressive.serve.progressive.end.date = '2026-12-10T09:00'
    flag.targeting.push(rollout, progressive)

    expect(issuesOf(flag)).toEqual({})
    const output = buildFlagFile({ flags: [flag] })
    expect(flagFileSchema.parse(output)).toEqual(output)

    const published = JSON.parse(getFlagFileJsonSchema()) as {
      properties: {
        flags: { additionalProperties: { properties: object } }
      }
    }
    expect(
      Object.keys(published.properties.flags.additionalProperties.properties),
    ).toEqual([
      'variations',
      'targeting',
      'defaultRule',
      'trackEvents',
      'disable',
      'version',
      'metadata',
    ])
  })
})

describe('attribute names', () => {
  it('rejects words the query language reserves', () => {
    for (const word of ['not', 'AND', 'or', 'in', 'true', 'eq']) {
      const flag = createExampleFlag()
      flag.targeting[0].query.children = [condition('a', { field: word })]
      expect(issuesOf(flag)['targeting.0.query.children.0.field']).toMatch(
        /reserved word/,
      )
    }
  })

  it('accepts names that merely contain a reserved word', () => {
    const flag = createExampleFlag()
    flag.targeting[0].query.children = [
      condition('a', { field: 'notes' }),
      condition('b', { field: 'user.in_beta' }),
    ]
    expect(issuesOf(flag)).toEqual({})
  })
})
