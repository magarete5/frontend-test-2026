import { z } from 'zod'

import { COMBINATORS, OPERATOR_IDS, getOperandKind } from './operators'
import { parseList } from './query-serializer'
import { FLAG_TYPES } from './types'
import type { QueryGroup, QueryGroupFormValue } from './types'
import { parseVariationValue } from './variation-value'

/**
 * Validation for the whole editor. The schema is attached to the form once
 * (see `form/use-feature-flag-form.ts`); TanStack Form routes every issue to
 * the field whose name matches the issue path, at any nesting depth.
 *
 * Every message says what is wrong and what to do about it.
 */

const FLAG_NAME_PATTERN = /^[A-Za-z0-9._-]*$/
const ATTRIBUTE_PATTERN = /^[A-Za-z_][\w.-]*$/

export const MAX_DESCRIPTION_LENGTH = 200

const attributeSchema = z.string().superRefine((value, ctx) => {
  const attribute = value.trim()
  if (attribute === '') {
    ctx.addIssue({
      code: 'custom',
      message: 'Enter the user attribute to check, e.g. group',
    })
  } else if (!ATTRIBUTE_PATTERN.test(attribute)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Use a name without spaces, e.g. group or user.plan',
    })
  }
})

export const conditionSchema = z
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
  })

/**
 * Recursive: a group holds conditions and further groups. `z.lazy` defers the
 * self reference; the explicit type is what makes TypeScript accept it. The
 * input side is the opaque form view (see `FeatureFlagFormValues`), the output
 * side is the fully typed tree.
 */
export const groupSchema: z.ZodType<QueryGroup, QueryGroupFormValue> = z.lazy(
  () =>
    z.object({
      id: z.string(),
      kind: z.literal('group'),
      combinator: z.enum(COMBINATORS),
      not: z.boolean(),
      children: z
        .array(z.union([conditionSchema, groupSchema]))
        .min(1, 'This group is empty. Add a condition or remove the group.'),
    }),
)

export const variationSchema = z.object({
  id: z.string(),
  name: z
    .string()
    .refine((name) => name.trim() !== '', 'Give this variation a name'),
  value: z.string(),
})

export const targetingRuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  query: groupSchema,
  variationId: z.string(),
  percentage: z
    .number({ error: 'Enter a percentage between 0 and 100' })
    .min(0, 'Percentage cannot be below 0')
    .max(100, 'Percentage cannot be above 100'),
})

export const featureFlagSchema = z
  .object({
    name: z
      .string()
      .min(1, 'Flag name is required')
      .regex(
        FLAG_NAME_PATTERN,
        'Use only letters, numbers, ".", "_" and "-", without spaces',
      ),
    description: z
      .string()
      .max(
        MAX_DESCRIPTION_LENGTH,
        `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters`,
      ),
    enabled: z.boolean(),
    type: z.enum(FLAG_TYPES),
    variations: z
      .array(variationSchema)
      .min(1, 'A flag needs at least one variation. Add one.'),
    targeting: z.array(targetingRuleSchema),
    defaultRule: z.object({ variationId: z.string() }),
  })
  // Rules that span several fields live here, each reported on the field the
  // user has to change.
  .superRefine((flag, ctx) => {
    const seenVariationNames = new Set<string>()
    flag.variations.forEach((variation, index) => {
      const name = variation.name.trim()
      if (name !== '' && seenVariationNames.has(name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variations', index, 'name'],
          message: `"${name}" is already used. Variation names must be unique.`,
        })
      }
      seenVariationNames.add(name)

      const parsed = parseVariationValue(flag.type, variation.value)
      if (!parsed.ok) {
        ctx.addIssue({
          code: 'custom',
          path: ['variations', index, 'value'],
          message: parsed.message,
        })
      }
    })

    const variationIds = new Set(flag.variations.map((v) => v.id))
    const seenRuleNames = new Set<string>()
    flag.targeting.forEach((rule, index) => {
      if (!variationIds.has(rule.variationId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['targeting', index, 'variationId'],
          message: 'Choose the variation this rule serves',
        })
      }

      const name = rule.name.trim()
      if (name !== '' && seenRuleNames.has(name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['targeting', index, 'name'],
          message: `"${name}" is already used. Rule names must be unique.`,
        })
      }
      seenRuleNames.add(name)
    })

    if (!variationIds.has(flag.defaultRule.variationId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultRule', 'variationId'],
        message: 'Choose the variation served when no rule matches',
      })
    }
  })
