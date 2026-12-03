import { memo } from 'react'
import { useStore } from '@tanstack/react-form'

import { NativeSelect } from '#/components/ui/native-select'
import { cn } from '#/lib/utils'

import { fieldDomId, useFieldMessage } from '../../form/field-feedback'
import type { Option } from '../../form/fields/choice-fields'
import { FieldFrame } from '../../form/fields/field-shell'
import { getServe } from '../../form/serve-paths'
import type { RuleShareName, ServePath } from '../../form/serve-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useVariationOptions } from '../../form/use-flag-lists'
import { prepareRollout } from '../../model/defaults'
import type { ServeMode } from '../../model/types'
import { InlineText } from '../layout/building-blocks'
import { PercentageRollout } from './percentage-rollout'
import { ProgressiveRollout } from './progressive-rollout'

type RolloutMode = Exclude<ServeMode, 'variation'>

/** The rollout entries that follow the variations in the Serve select. */
const ROLLOUT_OPTIONS: (Option & { value: RolloutMode })[] = [
  { value: 'percentage', label: 'A percentage rollout' },
  { value: 'progressive', label: 'A progressive rollout' },
]

/** Prefix of a select value that stands for one variation. */
const VARIATION_PREFIX = 'variation:'

function variationValue(variationId: string): string {
  return `${VARIATION_PREFIX}${variationId}`
}

/** A rollout moves users between variations, so it needs two of them. */
const MIN_VARIATIONS_FOR_ROLLOUT = 2

export interface ServePartProps {
  form: FeatureFlagForm
  flagIndex: number
  /** The serve configuration to edit: a rule's or the default rule's. */
  path: ServePath
}

interface ServeEditorProps extends ServePartProps {
  /**
   * A targeting rule can limit a single variation to a share of the users it
   * matches. The default rule has no such share.
   */
  shareName?: RuleShareName
  /** Keeps the "Serve" label for screen readers when a heading already says it. */
  hideLabel?: boolean
}

/**
 * What a rule serves: one variation, a percentage rollout across variations
 * or a progressive rollout over time. As in the GO Feature Flag editor, one
 * select offers every variation followed by the two rollouts.
 *
 * Each part subscribes to the slice of the form it shows, so renaming a
 * variation re-renders the places that print its name and nothing else.
 */
function ServeEditorComponent({
  shareName,
  hideLabel = false,
  ...part
}: ServeEditorProps) {
  const { form, path } = part
  const mode = useStore(
    form.store,
    (state) => getServe(state.values, path)?.mode ?? 'variation',
  )

  return (
    <div className="space-y-3">
      {/* Reads as one sentence: "[variation] to [50] % of matching users".
          When the row is too narrow, the second half wraps as a whole
          instead of every word taking a line. */}
      <div className="flex flex-wrap items-start gap-2">
        <ServeSelect {...part} hideLabel={hideLabel} />
        {mode === 'variation' && shareName ? (
          <div className="flex items-start gap-2">
            <InlineText>to</InlineText>
            <form.AppField name={shareName}>
              {(field) => (
                <field.PercentageField
                  label="Percentage of matching users"
                  hideLabel
                />
              )}
            </form.AppField>
            <InlineText className="whitespace-nowrap">
              of matching users
            </InlineText>
          </div>
        ) : null}
      </div>

      {mode === 'percentage' ? <PercentageRollout {...part} /> : null}
      {mode === 'progressive' ? <ProgressiveRollout {...part} /> : null}
    </div>
  )
}

export const ServeEditor = memo(ServeEditorComponent)

/**
 * The Serve select. It edits two fields at once (the mode, and which
 * variation), so it is a control of its own rather than a field component,
 * and it writes the serve configuration in one update.
 */
function ServeSelect({
  form,
  flagIndex,
  path,
  hideLabel,
}: ServePartProps & { hideLabel: boolean }) {
  const variationOptions = useVariationOptions(form, flagIndex)
  const variationName = `${path}.variationId` as const
  const selected = useStore(form.store, (state) => {
    const serve = getServe(state.values, path)
    if (!serve) return ''
    return serve.mode === 'variation'
      ? variationValue(serve.variationId)
      : serve.mode
  })
  // The only problem this control can have is a variation that no longer
  // exists, which is the result of something the user just did. It is shown
  // straight away instead of waiting for the field to be visited.
  const message = useFieldMessage(form, variationName)

  const isKnown =
    !selected.startsWith(VARIATION_PREFIX) ||
    variationOptions.some((option) => variationValue(option.value) === selected)
  // A rollout that is already selected stays in the list, so the select can
  // always show its own value.
  const rolloutOptions = ROLLOUT_OPTIONS.filter(
    (option) =>
      variationOptions.length >= MIN_VARIATIONS_FOR_ROLLOUT ||
      option.value === selected,
  )

  function select(value: string) {
    if (value.startsWith(VARIATION_PREFIX)) {
      const variationId = value.slice(VARIATION_PREFIX.length)
      form.setFieldValue(path, (serve) => ({
        ...serve,
        mode: 'variation' as const,
        variationId,
      }))
      return
    }
    const rollout = ROLLOUT_OPTIONS.find((option) => option.value === value)
    if (!rollout) return
    form.setFieldValue(path, (serve) =>
      prepareRollout(serve, rollout.value, new Date()),
    )
  }

  return (
    <FieldFrame
      id={fieldDomId(variationName)}
      label="Serve"
      hideLabel={hideLabel}
      message={message}
      className="flex-1 basis-48 @md:max-w-80"
    >
      {(control) => (
        <NativeSelect
          {...control}
          value={selected}
          onChange={(event) => select(event.target.value)}
          className={cn(!isKnown && 'text-muted-foreground')}
        >
          {isKnown ? null : (
            <option value={selected} disabled>
              Choose a variation
            </option>
          )}
          {/* Grouped as in the GO Feature Flag editor, so a rollout does not
              read as one more variation name. */}
          <optgroup label="Variation">
            {variationOptions.map((option) => (
              <option key={option.value} value={variationValue(option.value)}>
                {option.label}
              </option>
            ))}
          </optgroup>
          {rolloutOptions.length > 0 ? (
            <optgroup label="Rollout">
              {rolloutOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ) : null}
        </NativeSelect>
      )}
    </FieldFrame>
  )
}
