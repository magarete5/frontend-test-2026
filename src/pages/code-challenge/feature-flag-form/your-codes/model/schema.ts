import { z } from 'zod'

import {
  COMBINATORS,
  OPERATOR_IDS,
  RESERVED_WORDS,
  getOperandKind,
} from './operators'
import { percentageProblem, summarizeShares } from './percentage'
import { literalProblem, parseList } from './query-serializer'
import { parseLocalDateTime } from './rollout-date'
import { FLAG_TYPES, SERVE_MODES } from './types'
import type {
  QueryGroup,
  QueryGroupFormValue,
  RolloutStep,
  ServeConfig,
} from './types'
import { describeJsonKind, parseVariationValue } from './variation-value'

/**
 * Validation for the whole editor. The schema is run in one place
 * (`form/validate-editor.ts`), which turns the path of each issue into the
 * name of the field it belongs to, at any nesting depth.
 *
 * Every message says what is wrong and what to do about it.
 */

const FLAG_NAME_PATTERN = /^[A-Za-z0-9._-]*$/
/**
 * Attribute names as GO Feature Flag's query grammar reads them: dot
 * separated segments that each start with a letter.
 */
const ATTRIBUTE_PATTERN =
  /^[A-Za-z][A-Za-z0-9_:-]*(\.[A-Za-z][A-Za-z0-9_:-]*)*$/

export const MAX_DESCRIPTION_LENGTH = 200
const MAX_VERSION_LENGTH = 40

/** The metadata key the Description field is written to. */
export const DESCRIPTION_METADATA_KEY = 'description'

type IssuePath = (string | number)[]
type Report = (path: IssuePath, message: string) => void

/**
 * A number whose range is checked by hand, because it only matters in one of
 * the serve modes. An emptied input holds NaN, which must not be reported for
 * a mode that is not in use.
 */
const unchecked = z.custom<number>()

/**
 * Reports every member of a group of equal names, not only the later ones:
 * the field the user just typed in is the one that has to show the message.
 */
function reportDuplicates(
  names: readonly string[],
  report: (index: number, name: string) => void,
) {
  const counts = new Map<string, number>()
  for (const name of names) {
    if (name !== '') counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  names.forEach((name, index) => {
    if ((counts.get(name) ?? 0) > 1) report(index, name)
  })
}

const attributeSchema = z.string().superRefine((value, ctx) => {
  const attribute = value.trim()
  if (attribute === '') {
    ctx.addIssue({
      code: 'custom',
      message: 'Enter the user attribute to check, e.g. group',
    })
    return
  }
  if (!ATTRIBUTE_PATTERN.test(attribute)) {
    ctx.addIssue({
      code: 'custom',
      message:
        'Start with a letter and use only letters, numbers, "_", "-", ":" and ".", e.g. group or user.plan',
    })
    return
  }
  // `user.in` is as unreadable to the parser as `in` on its own.
  const reserved = attribute
    .split('.')
    .find((segment) => RESERVED_WORDS.has(segment.toLowerCase()))
  if (reserved) {
    ctx.addIssue({
      code: 'custom',
      message: `"${reserved}" is a reserved word in queries. Use another attribute name.`,
    })
  }
})

const conditionSchema = z
  .object({
    id: z.string(),
    kind: z.literal('condition'),
    field: attributeSchema,
    operator: z.enum(OPERATOR_IDS),
    value: z.string(),
  })
  .superRefine((condition, ctx) => {
    const operand = getOperandKind(condition.operator)
    if (operand === 'single' && condition.value.trim() === '') {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Enter a value to compare with',
      })
    }
    if (operand === 'list' && parseList(condition.value).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Enter one or more values separated by commas',
      })
    }

    if (operand === 'none') return
    const isList = operand === 'list'
    const values = isList ? parseList(condition.value) : [condition.value]
    const problem = values
      .map((value) => literalProblem(value, isList))
      .find(Boolean)
    if (problem) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: problem })
    }
  })

/**
 * Recursive: a group holds conditions and further groups. `z.lazy` defers the
 * self reference; the explicit type is what makes TypeScript accept it. The
 * input side is the opaque form view (see `EditorFormValues`), the output
 * side is the fully typed tree.
 */
const groupSchema: z.ZodType<QueryGroup, QueryGroupFormValue> = z.lazy(() =>
  z.object({
    id: z.string(),
    kind: z.literal('group'),
    combinator: z.enum(COMBINATORS),
    not: z.boolean(),
    children: z
      .array(z.union([conditionSchema, groupSchema]))
      .min(1, 'This group is empty. Add a condition to it.'),
  }),
)

const variationSchema = z.object({
  id: z.string(),
  name: z
    .string()
    .refine((name) => name.trim() !== '', 'Enter a variation name, e.g. on'),
  value: z.string(),
})

const rolloutStepSchema = z.object({
  variationId: z.string(),
  percentage: unchecked,
  date: z.string(),
})

/** Shape only. Which parts must be valid depends on the mode (`checkServe`). */
const serveSchema = z.object({
  mode: z.enum(SERVE_MODES),
  variationId: z.string(),
  percentages: z.record(z.string(), unchecked),
  progressive: z.object({
    initial: rolloutStepSchema,
    end: rolloutStepSchema,
  }),
})

const targetingRuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  query: groupSchema,
  serve: serveSchema,
  percentage: unchecked,
})

const metadataEntrySchema = z.object({
  id: z.string(),
  key: z.string(),
  value: z.string(),
})

function checkRolloutStep(
  step: RolloutStep,
  path: IssuePath,
  variationIds: ReadonlySet<string>,
  report: Report,
) {
  if (!variationIds.has(step.variationId)) {
    report([...path, 'variationId'], 'Choose a variation')
  }
  const problem = percentageProblem(step.percentage)
  if (problem) report([...path, 'percentage'], problem)
  if (step.date.trim() === '') {
    report([...path, 'date'], 'Choose a date and time')
  } else if (!parseLocalDateTime(step.date)) {
    report(
      [...path, 'date'],
      'This date is not valid. Choose a date with a four-digit year.',
    )
  }
}

/** Validates the part of a serve configuration its mode actually uses. */
function checkServe(
  serve: ServeConfig,
  path: IssuePath,
  variationIds: ReadonlySet<string>,
  missingVariationMessage: string,
  report: Report,
) {
  switch (serve.mode) {
    case 'variation':
      if (!variationIds.has(serve.variationId)) {
        report([...path, 'variationId'], missingVariationMessage)
      }
      return

    case 'percentage': {
      const summary = summarizeShares(serve.percentages, variationIds)
      for (const id of summary.invalidIds) {
        const problem = percentageProblem(serve.percentages[id])
        if (problem) report([...path, 'percentages', id], problem)
      }
      if (summary.invalidIds.length === 0 && !summary.isComplete) {
        report(
          [...path, 'percentages'],
          `The percentages add up to ${summary.total}%. They must total 100%.`,
        )
      }
      return
    }

    case 'progressive': {
      const { initial, end } = serve.progressive
      checkRolloutStep(
        initial,
        [...path, 'progressive', 'initial'],
        variationIds,
        report,
      )
      checkRolloutStep(
        end,
        [...path, 'progressive', 'end'],
        variationIds,
        report,
      )

      // GO Feature Flag rejects a rollout that goes backwards, and reads an
      // end of 0 as 100, so neither can be written to the file as entered.
      if (
        !percentageProblem(initial.percentage) &&
        !percentageProblem(end.percentage)
      ) {
        if (end.percentage < initial.percentage) {
          report(
            [...path, 'progressive', 'end', 'percentage'],
            `The rollout cannot end below where it starts. Enter ${initial.percentage} or more.`,
          )
        } else if (end.percentage === 0) {
          report(
            [...path, 'progressive', 'end', 'percentage'],
            'The rollout must end above 0%. Enter a higher percentage.',
          )
        }
      }

      const start = parseLocalDateTime(initial.date)
      const stop = parseLocalDateTime(end.date)
      if (start && stop && stop <= start) {
        report(
          [...path, 'progressive', 'end', 'date'],
          'The rollout must end after it starts. Choose a later date.',
        )
      }
      return
    }
  }
}

export const featureFlagSchema = z
  .object({
    id: z.string(),
    name: z
      .string()
      .min(1, 'Enter a flag name, e.g. my-new-feature')
      .regex(
        FLAG_NAME_PATTERN,
        'Use only letters, numbers, ".", "_" and "-", without spaces',
      ),
    description: z
      .string()
      .max(
        MAX_DESCRIPTION_LENGTH,
        `Keep the description to ${MAX_DESCRIPTION_LENGTH} characters or fewer`,
      ),
    enabled: z.boolean(),
    trackEvents: z.boolean(),
    version: z
      .string()
      .max(
        MAX_VERSION_LENGTH,
        `Keep the version to ${MAX_VERSION_LENGTH} characters or fewer`,
      ),
    type: z.enum(FLAG_TYPES),
    variations: z
      .array(variationSchema)
      .min(1, 'A flag needs at least one variation. Add one.'),
    targeting: z.array(targetingRuleSchema),
    defaultRule: serveSchema,
    metadata: z.array(metadataEntrySchema),
  })
  // Rules that span several fields live here, each reported on the field the
  // user has to change.
  .superRefine((flag, ctx) => {
    const report: Report = (path, message) =>
      ctx.addIssue({ code: 'custom', path, message })

    reportDuplicates(
      flag.variations.map((variation) => variation.name.trim()),
      (index, name) =>
        report(
          ['variations', index, 'name'],
          `"${name}" is used more than once. Variation names must be unique.`,
        ),
    )

    // GO Feature Flag requires every variation of a flag to have the same
    // type. Only a JSON flag can break that: `{}` next to `[]` or `"text"`.
    let firstKind: string | undefined
    flag.variations.forEach((variation, index) => {
      const parsed = parseVariationValue(flag.type, variation.value)
      if (!parsed.ok) {
        report(['variations', index, 'value'], parsed.message)
        return
      }
      if (flag.type !== 'json') return
      const kind = describeJsonKind(parsed.value)
      firstKind ??= kind
      if (kind !== firstKind) {
        report(
          ['variations', index, 'value'],
          `This is ${kind} but the first variation is ${firstKind}. Use the same kind of value in every variation.`,
        )
      }
    })

    const variationIds = new Set(flag.variations.map((v) => v.id))
    reportDuplicates(
      flag.targeting.map((rule) => rule.name.trim()),
      (index, name) =>
        report(
          ['targeting', index, 'name'],
          `"${name}" is used more than once. Rule names must be unique.`,
        ),
    )
    flag.targeting.forEach((rule, index) => {
      checkServe(
        rule.serve,
        ['targeting', index, 'serve'],
        variationIds,
        'Choose the variation this rule serves',
        report,
      )
      if (rule.serve.mode === 'variation') {
        const problem = percentageProblem(rule.percentage)
        if (problem) report(['targeting', index, 'percentage'], problem)
      }
    })

    checkServe(
      flag.defaultRule,
      ['defaultRule'],
      variationIds,
      'Choose the variation served when no rule matches',
      report,
    )

    flag.metadata.forEach((entry, index) => {
      const key = entry.key.trim()
      if (key === '') {
        report(['metadata', index, 'key'], 'Enter a key, e.g. owner')
      } else if (key === DESCRIPTION_METADATA_KEY) {
        report(
          ['metadata', index, 'key'],
          'This key is reserved. Use the Description field instead.',
        )
      }
    })
    reportDuplicates(
      flag.metadata.map((entry) => entry.key.trim()),
      (index, key) =>
        report(
          ['metadata', index, 'key'],
          `"${key}" is used more than once. Metadata keys must be unique.`,
        ),
    )
  })

/** The whole editor: every flag, plus the rule that ties them together. */
export const editorSchema = z
  .object({
    flags: z.array(featureFlagSchema).min(1, 'Add at least one flag'),
  })
  .superRefine((editor, ctx) => {
    reportDuplicates(
      editor.flags.map((flag) => flag.name.trim()),
      (index, name) =>
        ctx.addIssue({
          code: 'custom',
          path: ['flags', index, 'name'],
          message: `"${name}" is used more than once. Flag names must be unique.`,
        }),
    )
  })
