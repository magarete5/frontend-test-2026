import { z } from 'zod'

import { serializeQuery } from './query-serializer'
import type { QuoteStyle } from './query-serializer'
import { toIsoTimestamp } from './rollout-date'
import { DESCRIPTION_METADATA_KEY } from './schema'
import type {
  EditorState,
  FeatureFlag,
  JsonValue,
  RolloutStep,
  ServeConfig,
  TargetingRule,
} from './types'
import { parseVariationValue } from './variation-value'

/**
 * Maps the editor state to the flag file.
 *
 * The default format follows the assignment's `expected.json`: flags sit under
 * `flags`, keys keep that file's order, and a rule that serves one variation
 * carries a numeric `percentage`. Everything `expected.json` does not show
 * (rollouts, `trackEvents`, `disable`, `version`, `metadata`) is written the
 * way GO Feature Flag writes it, and only when it carries information, so the
 * example flag still serializes to exactly the expected document.
 *
 * `expected.json` differs from what GO Feature Flag itself loads in three
 * places, so there is a second format for a file its relay proxy accepts.
 */

/**
 * - `assignment`: the shape of `expected.json`.
 * - `goff`: a file GO Feature Flag loads. Flags sit at the top level, query
 *   strings use double quotes, and a rule has no numeric `percentage` (GO
 *   Feature Flag only knows a percentage per variation).
 */
export type FlagFileFormat = 'assignment' | 'goff'

const QUOTE_STYLES: Record<FlagFileFormat, QuoteStyle> = {
  assignment: 'single',
  goff: 'double',
}

interface RolloutStepOutput {
  variation?: string
  percentage?: number
  date?: string
}

interface ProgressiveRolloutOutput {
  initial: RolloutStepOutput
  end: RolloutStepOutput
}

/** What a rule serves; exactly one of the three keys is present. */
interface ServeOutput {
  variation?: string
  percentage?: Record<string, number>
  progressiveRollout?: ProgressiveRolloutOutput
}

interface TargetingRuleOutput {
  name?: string
  query: string
  /** A number for a single variation, a map for a percentage rollout. */
  percentage?: number | Record<string, number>
  variation?: string
  progressiveRollout?: ProgressiveRolloutOutput
}

export interface FlagOutput {
  variations: Record<string, JsonValue>
  targeting?: TargetingRuleOutput[]
  defaultRule: ServeOutput
  trackEvents?: false
  disable?: true
  version?: string
  metadata?: Record<string, string>
}

export interface FlagFileOutput {
  flags: Record<string, FlagOutput>
}

/** Resolves a variation id to its name; unknown ids resolve to nothing. */
type NameOf = (variationId: string) => string | undefined

/**
 * Builds an object whose keys are names the user typed. Assigning such a name
 * with `object[name] = value` breaks for `__proto__`, which sets the prototype
 * instead of adding a key; `Object.fromEntries` always defines an own key.
 */
function toRecord<T>(entries: [name: string, value: T][]): Record<string, T> {
  return Object.fromEntries(entries)
}

function buildRolloutStep(
  step: RolloutStep,
  nameOf: NameOf,
): RolloutStepOutput {
  const variation = nameOf(step.variationId)
  const date = toIsoTimestamp(step.date)
  return {
    ...(variation ? { variation } : {}),
    ...(Number.isFinite(step.percentage)
      ? { percentage: step.percentage }
      : {}),
    ...(date ? { date } : {}),
  }
}

function buildServe(
  serve: ServeConfig,
  flag: FeatureFlag,
  nameOf: NameOf,
): ServeOutput {
  switch (serve.mode) {
    case 'variation': {
      const variation = nameOf(serve.variationId)
      return variation ? { variation } : {}
    }
    case 'percentage': {
      return {
        percentage: toRecord(
          flag.variations.map((variation) => {
            const share = serve.percentages[variation.id]
            return [variation.name.trim(), Number.isFinite(share) ? share : 0]
          }),
        ),
      }
    }
    case 'progressive':
      return {
        progressiveRollout: {
          initial: buildRolloutStep(serve.progressive.initial, nameOf),
          end: buildRolloutStep(serve.progressive.end, nameOf),
        },
      }
  }
}

function buildRule(
  rule: TargetingRule,
  flag: FeatureFlag,
  nameOf: NameOf,
  format: FlagFileFormat,
): TargetingRuleOutput {
  const name = rule.name.trim()
  const hasShare =
    format === 'assignment' &&
    rule.serve.mode === 'variation' &&
    Number.isFinite(rule.percentage)

  return {
    ...(name ? { name } : {}),
    query: serializeQuery(rule.query, QUOTE_STYLES[format]),
    ...(hasShare ? { percentage: rule.percentage } : {}),
    ...buildServe(rule.serve, flag, nameOf),
  }
}

/**
 * Builds one flag. It is called on every change, so it has to cope with
 * input that is not valid yet: an unparsable value is shown as typed and a
 * missing reference is left out.
 */
export function buildFlag(
  flag: FeatureFlag,
  format: FlagFileFormat = 'assignment',
): FlagOutput {
  const names = new Map(
    flag.variations.map((variation) => [variation.id, variation.name.trim()]),
  )
  const nameOf: NameOf = (id) => names.get(id) || undefined

  const variations = toRecord(
    flag.variations.map((variation): [string, JsonValue] => {
      const parsed = parseVariationValue(flag.type, variation.value)
      return [variation.name.trim(), parsed.ok ? parsed.value : variation.value]
    }),
  )

  const targeting = flag.targeting.map((rule) =>
    buildRule(rule, flag, nameOf, format),
  )

  const description = flag.description.trim()
  const metadata = toRecord([
    ...(description
      ? [[DESCRIPTION_METADATA_KEY, description] as [string, string]]
      : []),
    ...flag.metadata
      .filter((entry) => entry.key.trim() !== '')
      .map((entry): [string, string] => [entry.key.trim(), entry.value]),
  ])

  const version = flag.version.trim()
  return {
    variations,
    ...(targeting.length > 0 ? { targeting } : {}),
    defaultRule: buildServe(flag.defaultRule, flag, nameOf),
    ...(flag.trackEvents ? {} : { trackEvents: false as const }),
    ...(flag.enabled ? {} : { disable: true as const }),
    ...(version ? { version } : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
  }
}

/** Every flag of the file, keyed by name. */
function buildFlags(
  state: EditorState,
  format: FlagFileFormat,
): Record<string, FlagOutput> {
  return toRecord(
    state.flags.map((flag) => [flag.name.trim(), buildFlag(flag, format)]),
  )
}

/** The file in the assignment's format. */
export function buildFlagFile(state: EditorState): FlagFileOutput {
  return { flags: buildFlags(state, 'assignment') }
}

/** The file as GO Feature Flag loads it: flags keyed by name, no wrapper. */
export function buildGoffFlagFile(
  state: EditorState,
): Record<string, FlagOutput> {
  return buildFlags(state, 'goff')
}

export function stringifyFlagFile(
  state: EditorState,
  format: FlagFileFormat = 'assignment',
): string {
  const file =
    format === 'goff' ? buildGoffFlagFile(state) : buildFlagFile(state)
  return JSON.stringify(file, null, 2)
}

const variationValueSchema = z.union([
  z.boolean(),
  z.string(),
  z.number(),
  z.record(z.string(), z.unknown()),
  z.array(z.unknown()),
])

const percentSchema = z.number().min(0).max(100)

const percentageRolloutSchema = z
  .record(z.string(), percentSchema)
  .describe('Percentage of users per variation. They add up to 100.')

const rolloutStepOutputSchema = z.object({
  variation: z.string(),
  percentage: percentSchema,
  date: z.iso.datetime(),
})

const progressiveRolloutSchema = z
  .object({ initial: rolloutStepOutputSchema, end: rolloutStepOutputSchema })
  .describe('Moves users from one variation to another between two dates.')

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
                .union([percentSchema, percentageRolloutSchema])
                .optional()
                .describe(
                  'A number: share of matching users that get `variation`. An object: percentage rollout across variations.',
                ),
              variation: z
                .string()
                .optional()
                .describe('Variation served by this rule.'),
              progressiveRollout: progressiveRolloutSchema.optional(),
            }),
          )
          .optional()
          .describe('Rules evaluated in order. The first match wins.'),
        defaultRule: z
          .object({
            variation: z.string().optional(),
            percentage: percentageRolloutSchema.optional(),
            progressiveRollout: progressiveRolloutSchema.optional(),
          })
          .describe('What is served when no targeting rule matches.'),
        trackEvents: z
          .boolean()
          .optional()
          .describe('Present and false when usage events are not collected.'),
        disable: z
          .boolean()
          .optional()
          .describe('Present and true when the flag is switched off.'),
        version: z.string().optional(),
        metadata: z
          .record(z.string(), z.string())
          .optional()
          .describe('Free-form information about the flag.'),
      }),
    )
    .describe('Feature flags keyed by flag name.'),
})

let cachedJsonSchema: string | undefined

export function getFlagFileJsonSchema(): string {
  cachedJsonSchema ??= JSON.stringify(z.toJSONSchema(flagFileSchema), null, 2)
  return cachedJsonSchema
}
