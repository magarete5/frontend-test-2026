import { describe, expect, it } from 'vitest'

import {
  createExampleFlag,
  createTargetingRule,
  createVariation,
  prepareRollout,
} from '../defaults'
import {
  buildFlagFile,
  buildGoffFlagFile,
  flagFileSchema,
  stringifyFlagFile,
} from '../output'
import { summarizeShares } from '../percentage'
import {
  formatLiteral,
  literalProblem,
  parseList,
  serializeQuery,
} from '../query-serializer'
import { featureFlagSchema } from '../schema'
import type { OperatorId } from '../operators'
import type { FeatureFlag, QueryCondition, QueryGroup } from '../types'

/**
 * Inputs a real GO Feature Flag would reject or read differently from what
 * the editor shows. Each case here once passed validation.
 */

function condition(overrides: Partial<QueryCondition> = {}): QueryCondition {
  return {
    id: 'c',
    kind: 'condition',
    field: 'group',
    operator: 'eq',
    value: 'beta',
    ...overrides,
  }
}

function rootOf(...children: QueryCondition[]): QueryGroup {
  return { id: 'root', kind: 'group', combinator: 'and', not: false, children }
}

function queryOf(operator: OperatorId, value: string): string {
  return serializeQuery(rootOf(condition({ operator, value })))
}

/** Every message of a flag, keyed by path. A path can carry several. */
function issuesOf(flag: FeatureFlag): Record<string, string[]> {
  const result = featureFlagSchema.safeParse(flag)
  const issues: Record<string, string[]> = {}
  if (result.success) return issues
  for (const issue of result.error.issues) {
    ;(issues[issue.path.join('.')] ??= []).push(issue.message)
  }
  return issues
}

function withCondition(overrides: Partial<QueryCondition>): FeatureFlag {
  const flag = createExampleFlag()
  flag.targeting[0].query.children = [condition(overrides)]
  return flag
}

const VALUE_PATH = 'targeting.0.query.children.0.value'
const FIELD_PATH = 'targeting.0.query.children.0.field'

describe('query literals per operator', () => {
  it('writes a string for operators that only compare text', () => {
    expect(queryOf('co', '555')).toBe("group co '555'")
    expect(queryOf('sw', 'true')).toBe("group sw 'true'")
    expect(queryOf('eq', '555')).toBe('group == 555')
    expect(queryOf('eq', 'true')).toBe('group == true')
  })

  it('does not compare the order of booleans', () => {
    expect(queryOf('gt', '18')).toBe('group > 18')
    expect(queryOf('gt', 'true')).toBe("group > 'true'")
  })

  it('keeps a list to one type', () => {
    expect(queryOf('in', '1, 2, 3')).toBe('group in [1, 2, 3]')
    expect(queryOf('in', '1.5, 2.5')).toBe('group in [1.5, 2.5]')
    // Integers next to decimals, numbers next to text, and booleans cannot
    // share a list, so they are written as strings.
    expect(queryOf('in', '1, 2.5')).toBe("group in ['1', '2.5']")
    expect(queryOf('in', '1, beta')).toBe("group in ['1', 'beta']")
    expect(queryOf('in', 'true, false')).toBe("group in ['true', 'false']")
  })

  it('accepts a pasted list with its brackets', () => {
    expect(parseList('["beta", "internal"]')).toEqual(['"beta"', '"internal"'])
    expect(queryOf('in', '["beta", "internal"]')).toBe(
      "group in ['beta', 'internal']",
    )
  })

  it('does not let an apostrophe swallow the next comma', () => {
    expect(parseList("O'Brien, Smith")).toEqual(["O'Brien", 'Smith'])
  })

  it('writes double quotes for GO Feature Flag', () => {
    expect(formatLiteral('beta', 'any', 'double')).toBe('"beta"')
    expect(formatLiteral("O'Brien", 'any', 'double')).toBe('"O\'Brien"')
    expect(
      serializeQuery(
        rootOf(condition({ operator: 'in', value: 'a, b' })),
        'double',
      ),
    ).toBe('group in ["a", "b"]')
  })
})

describe('numbers GO Feature Flag cannot read', () => {
  it('rejects a negative whole number inside a list', () => {
    expect(issuesOf(withCondition({ operator: 'in', value: '-1, 2' }))).toEqual(
      {
        [VALUE_PATH]: [
          'A list cannot hold the negative whole number -1. Write it with a decimal point, e.g. -1.0',
        ],
      },
    )
    // Outside a list, and as decimals inside one, negatives are fine.
    expect(issuesOf(withCondition({ operator: 'gt', value: '-1' }))).toEqual({})
    expect(
      issuesOf(withCondition({ operator: 'in', value: '-1.0, 2.5' })),
    ).toEqual({})
    expect(queryOf('in', '-1.0, 2.5')).toBe('group in [-1.0, 2.5]')
  })

  it('rejects a whole number too large to compare exactly', () => {
    expect(issuesOf(withCondition({ value: '99999999999999999999' }))).toEqual({
      [VALUE_PATH]: [
        '99999999999999999999 is too large for a number. Put it in quotes to compare it as text.',
      ],
    })
    expect(
      issuesOf(withCondition({ value: '"99999999999999999999"' })),
    ).toEqual({})
  })
})

describe('values that would change the meaning of a query', () => {
  it('names the characters a query string cannot carry', () => {
    expect(literalProblem('beta')).toBeUndefined()
    expect(literalProblem('"quoted on purpose"')).toBeUndefined()
    expect(literalProblem("O'Brien")).toBeUndefined()
    expect(literalProblem('say "hi"')).toMatch(/double quotes/)
    expect(literalProblem('a\\b')).toMatch(/backslashes/)
    expect(literalProblem('line\nbreak')).toMatch(/line breaks/)
  })

  it('rejects a value that closes its string and adds a condition', () => {
    expect(issuesOf(withCondition({ value: 'beta' }))).toEqual({})
    expect(
      issuesOf(withCondition({ value: '"beta" or key pr' })),
    ).toHaveProperty(VALUE_PATH)
    // Quotes at both ends do not make the quotes in between safe.
    expect(
      issuesOf(withCondition({ value: '"a" or key pr or name == "b"' })),
    ).toHaveProperty(VALUE_PATH)
    expect(
      issuesOf(withCondition({ operator: 'in', value: 'a, b"] or key pr' })),
    ).toHaveProperty(VALUE_PATH)
  })
})

describe('attribute names the query parser cannot read', () => {
  it.each(['null', '_x', 'a..b', 'user.', 'a.1b', '1st', 'user@mail', 'กลุ่ม'])(
    'rejects %s',
    (field) => {
      expect(issuesOf(withCondition({ field }))).toHaveProperty(FIELD_PATH)
    },
  )

  it('rejects a reserved word in any segment', () => {
    expect(issuesOf(withCondition({ field: 'user.in' }))[FIELD_PATH]).toEqual([
      '"in" is a reserved word in queries. Use another attribute name.',
    ])
  })

  it('says what a name may contain, not only that spaces are wrong', () => {
    expect(issuesOf(withCondition({ field: 'user@mail' }))[FIELD_PATH]).toEqual(
      [
        'Start with a letter and use only letters, numbers, "_", "-", ":" and ".", e.g. group or user.plan',
      ],
    )
  })

  it.each(['group', 'user.plan', 'company-id', 'ns:key', 'notes', 'a_b.c1'])(
    'accepts %s',
    (field) => {
      expect(issuesOf(withCondition({ field }))).toEqual({})
    },
  )
})

describe('names that must be unique', () => {
  it('reports a duplicate rule name on every rule that has it', () => {
    const flag = createExampleFlag()
    const second = structuredClone(flag.targeting[0])
    second.id = 'rule_2'
    flag.targeting.push(second)
    flag.targeting[0].name = 'beta'
    flag.targeting[1].name = ' beta '

    expect(Object.keys(issuesOf(flag))).toEqual([
      'targeting.0.name',
      'targeting.1.name',
    ])
  })

  it('does not treat empty names as duplicates', () => {
    const flag = createExampleFlag()
    const second = structuredClone(flag.targeting[0])
    second.id = 'rule_2'
    flag.targeting.push(second)
    expect(issuesOf(flag)).toEqual({})
  })
})

describe('percentages', () => {
  const ids = ['a', 'b', 'c']

  it('counts 33.3 + 33.3 + 33.4 as 100', () => {
    expect(summarizeShares({ a: 33.3, b: 33.3, c: 33.4 }, ids)).toEqual({
      total: 100,
      invalidIds: [],
      isComplete: true,
    })
  })

  it('does not round 99.9996 up to 100', () => {
    const summary = summarizeShares({ a: 99.9996, b: 0, c: 0 }, ids)
    expect(summary.total).toBe(99.9996)
    expect(summary.isComplete).toBe(false)
  })

  it('names the percentages that cannot be used', () => {
    const summary = summarizeShares({ a: 150, b: -1, c: Number.NaN }, ids)
    expect(summary.invalidIds).toEqual(['a', 'b', 'c'])
    expect(summary.isComplete).toBe(false)
  })

  it('reports a variation without a percentage instead of counting it as 0', () => {
    expect(summarizeShares({ a: 60, b: 40 }, ids)).toEqual({
      total: 100,
      invalidIds: ['c'],
      isComplete: false,
    })
    expect(summarizeShares({ a: 60, b: 40, c: 0 }, ids).isComplete).toBe(true)
    // An inherited property is not a percentage.
    expect(summarizeShares({}, ['toString']).invalidIds).toEqual(['toString'])
  })

  it('rejects a negative percentage with its own message', () => {
    const flag = createExampleFlag()
    flag.targeting[0].percentage = -1
    expect(issuesOf(flag)).toEqual({
      'targeting.0.percentage': ['Percentage cannot be below 0'],
    })
  })
})

describe('progressive rollout', () => {
  function progressiveFlag(initial: number, end: number): FeatureFlag {
    const flag = createExampleFlag()
    flag.defaultRule.mode = 'progressive'
    flag.defaultRule.progressive.initial.date = '2026-12-01T09:00'
    flag.defaultRule.progressive.end.date = '2026-12-10T09:00'
    flag.defaultRule.progressive.initial.percentage = initial
    flag.defaultRule.progressive.end.percentage = end
    return flag
  }
  const END_PERCENTAGE = 'defaultRule.progressive.end.percentage'

  it('accepts a rollout that grows or stays level above 0', () => {
    expect(issuesOf(progressiveFlag(0, 100))).toEqual({})
    expect(issuesOf(progressiveFlag(50, 50))).toEqual({})
  })

  it('rejects a rollout that ends below where it starts', () => {
    expect(issuesOf(progressiveFlag(80, 20))[END_PERCENTAGE]).toEqual([
      'The rollout cannot end below where it starts. Enter 80 or more.',
    ])
  })

  it('rejects an end of 0, which GO Feature Flag reads as 100', () => {
    expect(issuesOf(progressiveFlag(0, 0))[END_PERCENTAGE]).toEqual([
      'The rollout must end above 0%. Enter a higher percentage.',
    ])
  })

  it('rejects an end date that is not after the start date', () => {
    const flag = progressiveFlag(0, 100)
    flag.defaultRule.progressive.end.date = '2026-12-01T09:00'
    expect(issuesOf(flag)).toEqual({
      'defaultRule.progressive.end.date': [
        'The rollout must end after it starts. Choose a later date.',
      ],
    })
  })

  it('rejects a date whose UTC year needs five digits', () => {
    // The tests run west of UTC: the last evening of year 9999 there is
    // already year 10000 in UTC, which cannot be written as a timestamp.
    const flag = progressiveFlag(0, 100)
    flag.defaultRule.progressive.end.date = '9999-12-31T23:59'
    expect(issuesOf(flag)).toEqual({
      'defaultRule.progressive.end.date': [
        'This date is not valid. Choose a date with a four-digit year.',
      ],
    })

    flag.defaultRule.progressive.end.date = '9999-12-30T23:59'
    expect(issuesOf(flag)).toEqual({})
    expect(
      flagFileSchema.safeParse(buildFlagFile({ flags: [flag] })).success,
    ).toBe(true)
  })

  it('tells an unreadable date from a missing one', () => {
    const flag = progressiveFlag(0, 100)
    flag.defaultRule.progressive.initial.date = ''
    flag.defaultRule.progressive.end.date = '20261-12-10T09:00'
    expect(issuesOf(flag)).toEqual({
      'defaultRule.progressive.initial.date': ['Choose a date and time'],
      'defaultRule.progressive.end.date': [
        'This date is not valid. Choose a date with a four-digit year.',
      ],
    })
  })
})

describe('variation values that would be stored differently', () => {
  function flagOfType(type: FeatureFlag['type'], ...values: string[]) {
    const flag = createExampleFlag()
    flag.type = type
    flag.variations = values.map((value, index) => ({
      ...createVariation(type, index),
      id: `v${index}`,
      value,
    }))
    flag.targeting = []
    flag.defaultRule.variationId = 'v0'
    return flag
  }

  it('rejects notations Number() would silently convert', () => {
    expect(issuesOf(flagOfType('number', '0x1F'))).toHaveProperty(
      'variations.0.value',
    )
    expect(issuesOf(flagOfType('number', '12345678901234567890'))).toEqual({
      'variations.0.value': [
        'This number is too large to store exactly. Use a smaller number or a string flag.',
      ],
    })
    expect(issuesOf(flagOfType('number', '42', '-0.5', '1e3'))).toEqual({})
  })

  it('rejects JSON that cannot be written back as typed', () => {
    expect(issuesOf(flagOfType('json', '{"limit": 1e999}'))).toEqual({
      'variations.0.value': [
        'A number in this JSON is too large. Use a smaller number.',
      ],
    })
    expect(issuesOf(flagOfType('json', 'null'))).toEqual({
      'variations.0.value': [
        'A variation cannot be null. Enter a value, e.g. {}',
      ],
    })
  })

  it('requires JSON variations to be the same kind of value', () => {
    expect(issuesOf(flagOfType('json', '{"a": 1}', '[1, 2]', '{}'))).toEqual({
      'variations.1.value': [
        'This is a list but the first variation is an object. Use the same kind of value in every variation.',
      ],
    })
  })
})

describe('GO Feature Flag format', () => {
  it('differs from expected.json in the three places GO Feature Flag does', () => {
    const state = { flags: [createExampleFlag()] }

    expect(buildFlagFile(state)).toEqual({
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
    // No `flags` wrapper, double-quoted strings, no number under `percentage`.
    expect(buildGoffFlagFile(state)).toEqual({
      'my-new-feature': {
        variations: { on: true, off: false },
        targeting: [{ query: 'group == "beta"', variation: 'on' }],
        defaultRule: { variation: 'off' },
      },
    })
  })

  it('keeps a percentage rollout, which GO Feature Flag does understand', () => {
    const flag = createExampleFlag()
    flag.targeting[0].serve.mode = 'percentage'
    flag.targeting[0].serve.percentages = {
      variation_on: 10,
      variation_off: 90,
    }

    expect(
      buildGoffFlagFile({ flags: [flag] })['my-new-feature'].targeting,
    ).toEqual([{ query: 'group == "beta"', percentage: { on: 10, off: 90 } }])
  })

  it('is what the format option of stringifyFlagFile writes', () => {
    const state = { flags: [createExampleFlag()] }
    expect(JSON.parse(stringifyFlagFile(state, 'goff'))).toEqual(
      buildGoffFlagFile(state),
    )
    expect(JSON.parse(stringifyFlagFile(state))).toEqual(buildFlagFile(state))
  })
})

describe('switching a serve configuration to a rollout', () => {
  const now = new Date(2026, 11, 1, 9, 0)

  it('keeps the percentages that were entered', () => {
    const serve = createExampleFlag().defaultRule
    serve.percentages = { variation_on: 70, variation_off: 30 }

    expect(prepareRollout(serve, 'percentage', now)).toEqual({
      ...serve,
      mode: 'percentage',
    })
  })

  it('fills in the dates of a progressive rollout once', () => {
    const serve = createExampleFlag().defaultRule
    const first = prepareRollout(serve, 'progressive', now)
    expect(first.progressive.initial.date).toBe('2026-12-01T09:00')
    expect(first.progressive.end.date).toBe('2026-12-08T09:00')

    first.progressive.end.date = '2027-01-01T00:00'
    const again = prepareRollout(first, 'progressive', new Date(2030, 0, 1))
    expect(again.progressive).toEqual(first.progressive)
  })
})

describe('new targeting rules', () => {
  it('are called "Rule N" with a number that is not taken', () => {
    const ids = ['variation_on', 'variation_off']
    expect(createTargetingRule(ids).name).toBe('Rule 1')
    // The example rule has no name; the next rule is the second one.
    expect(createTargetingRule(ids, ['']).name).toBe('Rule 2')
    expect(createTargetingRule(ids, ['Rule 2', 'Rule 3']).name).toBe('Rule 4')
  })
})
