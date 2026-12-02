import type { RolloutStepKey } from '../../form/serve-paths'
import { useVariationOptions } from '../../form/use-variation-options'
import type { ServePartProps } from './serve-editor'

/** Moves users from one variation to another between two dates. */
export function ProgressiveRollout(props: ServePartProps) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Moves users from the start variation to the end variation between the
        two dates. Each percentage is the share of users on the end variation
        at that date. Dates are in your local time and are saved in UTC.
      </p>
      <RolloutStepFields {...props} stepKey="initial" title="Start on" />
      <RolloutStepFields {...props} stepKey="end" title="End on" />
    </div>
  )
}

interface RolloutStepFieldsProps extends ServePartProps {
  stepKey: RolloutStepKey
  title: string
}

/** One end of a progressive rollout: when, which variation and how much. */
function RolloutStepFields({
  form,
  flagIndex,
  path,
  stepKey,
  title,
}: RolloutStepFieldsProps) {
  return (
    // Wraps as two lines when narrow: the date, then "serve [variation] to
    // [n] %", instead of five stacked rows.
    <fieldset className="flex flex-wrap items-start gap-2">
      <legend className="mb-1.5 text-sm font-medium">{title}</legend>
      <form.AppField name={`${path}.progressive.${stepKey}.date`}>
        {(field) => (
          <field.DateTimeField
            label={`${title} date`}
            hideLabel
            className="w-full @md:w-56"
          />
        )}
      </form.AppField>
      <InlineText>serve</InlineText>
      <RolloutVariationSelect
        form={form}
        flagIndex={flagIndex}
        path={path}
        stepKey={stepKey}
        label={`${title} variation`}
      />
      <InlineText>to</InlineText>
      <form.AppField name={`${path}.progressive.${stepKey}.percentage`}>
        {(field) => (
          <field.NumberField
            label={`${title} percentage`}
            hideLabel
            suffix="%"
            min={0}
            max={100}
            step={1}
            className="w-28"
          />
        )}
      </form.AppField>
    </fieldset>
  )
}

function InlineText({ children }: { children: string }) {
  return (
    <span className="mt-1.5 text-sm text-muted-foreground">{children}</span>
  )
}

/** Its own component, so only the two selects follow variation renames. */
function RolloutVariationSelect({
  form,
  flagIndex,
  path,
  stepKey,
  label,
}: ServePartProps & { stepKey: RolloutStepKey; label: string }) {
  const variationOptions = useVariationOptions(form, flagIndex)

  return (
    <form.AppField name={`${path}.progressive.${stepKey}.variationId`}>
      {(field) => (
        // Like the Serve select: a variation that was just removed is a
        // problem the user caused a moment ago, so it is shown at once.
        <field.SelectField
          label={label}
          hideLabel
          showMessage="always"
          options={variationOptions}
          placeholder="Choose a variation"
          className="min-w-32 flex-1"
        />
      )}
    </form.AppField>
  )
}
