import { z } from 'zod'

import { serializeQuery } from './query-serializer'
import type { FeatureFlag, JsonValue } from './types'
import { parseVariationValue } from './variation-value'

/**
 * Maps the editor state to the flag file the assignment expects
 * (`expected.json`). Key order follows that file. Optional keys are only
 * written when they carry information, so the example flag serializes to
 * exactly the expected document.
 */

export interface TargetingRuleOutput {
  name?: string
  query: string
  percentage?: number
  variation?: string
}

export interface FlagOutput {
  variations: Record<string, JsonValue>
  targeting?: TargetingRuleOutput[]
  defaultRule: { variation?: string }
  disable?: true
  metadata?: { description: string }
}

export interface FlagFileOutput {
  flags: Record<string, FlagOutput>
}

/**
 * Builds the output from the current form state. It is called on every
 * change, so it has to cope with input that is not valid yet: an unparsable
 * value is shown as typed and a missing reference is left out.
 */
export function buildFlagFile(flag: FeatureFlag): FlagFileOutput {
  const variationNames = new Map(
    flag.variations.map((variation) => [variation.id, variation.name.trim()]),
  )
  const variationRef = (id: string) => {
    const name = variationNames.get(id)
    return name ? { variation: name } : {}
  }

  const variations: Record<string, JsonValue> = {}
  for (const variation of flag.variations) {
    const parsed = parseVariationValue(flag.type, variation.value)
    variations[variation.name.trim()] = parsed.ok
      ? parsed.value
      : variation.value
  }

  const targeting = flag.targeting.map((rule): TargetingRuleOutput => {
    const name = rule.name.trim()
    return {
      ...(name ? { name } : {}),
      query: serializeQuery(rule.query),
      ...(Number.isFinite(rule.percentage)
        ? { percentage: rule.percentage }
        : {}),
      ...variationRef(rule.variationId),
    }
  })

  const description = flag.description.trim()
  const output: FlagOutput = {
    variations,
    ...(targeting.length > 0 ? { targeting } : {}),
    defaultRule: variationRef(flag.defaultRule.variationId),
    ...(flag.enabled ? {} : { disable: true as const }),
    ...(description ? { metadata: { description } } : {}),
  }

  return { flags: { [flag.name.trim()]: output } }
}

export function stringifyFlagFile(flag: FeatureFlag): string {
  return JSON.stringify(buildFlagFile(flag), null, 2)
}

const variationValueSchema = z.union([
  z.boolean(),
  z.string(),
  z.number(),
  z.record(z.string(), z.unknown()),
  z.array(z.unknown()),
])

/** Contract of the generated file, the source of the "JSON Schema" tab. */
export const flagFileSchema = z.object({
  flags: z
    .record(
      z.string(),
      z.object({
        variations: z
          .record(z.string(), variationValueSchema)
          .describe('Every value the flag can resolve to, keyed by name.'),
        targeting: z
          .array(
            z.object({
              name: z.string().optional().describe('Optional rule name.'),
              query: z
                .string()
                .describe("Condition a user must match, e.g. group == 'beta'."),
              percentage: z
                .number()
                .min(0)
                .max(100)
                .describe('Share of matching users that get the variation.'),
              variation: z.string().describe('Variation served by this rule.'),
            }),
          )
          .optional()
          .describe('Rules evaluated in order. The first match wins.'),
        defaultRule: z
          .object({ variation: z.string() })
          .describe('Variation served when no targeting rule matches.'),
        disable: z
          .boolean()
          .optional()
          .describe('Present and true when the flag is switched off.'),
        metadata: z.object({ description: z.string() }).optional(),
      }),
    )
    .describe('Feature flags keyed by flag name.'),
})

let cachedJsonSchema: string | undefined

export function getFlagFileJsonSchema(): string {
  cachedJsonSchema ??= JSON.stringify(z.toJSONSchema(flagFileSchema), null, 2)
  return cachedJsonSchema
}
