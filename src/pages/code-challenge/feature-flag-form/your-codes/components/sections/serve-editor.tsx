import { memo } from 'react'
import { useStore } from '@tanstack/react-form'

import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { cn } from '#/lib/utils'

import { fieldDomId } from '../../form/field-feedback'
import { getFieldMessage } from '../../form/form-issues'
import { getServe } from '../../form/serve-paths'
import type { RuleShareName, ServePath } from '../../form/serve-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useVariationOptions } from '../../form/use-variation-options'
import { prepareRollout } from '../../model/defaults'
import type { ServeMode } from '../../model/types'
import { PercentageRollout } from './percentage-rollout'
import { ProgressiveRollout } from './progressive-rollout'

type RolloutMode = Exclude<ServeMode, 'variation'>

/** The rollout entries that follow the variations in the Serve select. */
const ROLLOUT_OPTIONS: { value: RolloutMode; label: string }[] = [
  { value: 'percentage', label: 'A percentage rollout' },
  { value: 'progressive', label: 'A progressive rollout' },
]

/** Prefix of a select value that stands for one variation. */
const VARIATION_PREFIX = 'variation:'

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
  form,
  flagIndex,
  path,
  shareName,
  hideLabel = false,
}: ServeEditorProps) {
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
        <ServeSelect
          form={form}
          flagIndex={flagIndex}
          path={path}
          hideLabel={hideLabel}
        />
        {mode === 'variation' && shareName ? (
          <div className="flex items-start gap-2">
            <span className="mt-1.5 text-sm text-muted-foreground">to</span>
            <form.AppField name={shareName}>
              {(share) => (
                <share.NumberField
                  label="Percentage of matching users"
                  hideLabel
                  suffix="%"
                  min={0}
                  max={100}
                  step={1}
                  className="w-28"
                />
              )}
            </form.AppField>
            <span className="mt-1.5 text-sm whitespace-nowrap text-muted-foreground">
              of matching users
            </span>
          </div>
        ) : null}
      </div>

      {mode === 'percentage' ? (
        <PercentageRollout form={form} flagIndex={flagIndex} path={path} />
      ) : null}
      {mode === 'progressive' ? (
        <ProgressiveRollout form={form} flagIndex={flagIndex} path={path} />
      ) : null}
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
      ? `${VARIATION_PREFIX}${serve.variationId}`
      : serve.mode
  })
  // The only problem this control can have is a variation that no longer
  // exists, which is the result of something the user just did. It is shown
  // straight away instead of waiting for the field to be visited.
  const message = useStore(form.store, (state) =>
    getFieldMessage(state.errorMap.onChange, variationName),
  )

  const id = fieldDomId(variationName)
  const messageId = `${id}-message`
  const isKnown =
    !selected.startsWith(VARIATION_PREFIX) ||
    variationOptions.some(
      (option) => `${VARIATION_PREFIX}${option.value}` === selected,
    )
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
    <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5 @md:max-w-80">
      <Label htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        Serve
      </Label>
      <NativeSelect
        id={id}
        value={selected}
        onChange={(event) => select(event.target.value)}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? messageId : undefined}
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
            <option
              key={option.value}
              value={`${VARIATION_PREFIX}${option.value}`}
            >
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
      {message ? (
        <p id={messageId} className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  )
}
