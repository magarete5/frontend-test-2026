import { useStore } from '@tanstack/react-form'
import { CircleAlert, CircleCheck } from 'lucide-react'

import { cn } from '#/lib/utils'

import { fieldDomId } from '../../form/field-feedback'
import { FOCUS_RING } from '../../form/fields/focus-ring'
import { getFieldMessage } from '../../form/form-issues'
import { getServe } from '../../form/serve-paths'
import type { ServePath } from '../../form/serve-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import {
  useVariationIds,
  useVariationLabel,
} from '../../form/use-variation-options'
import { summarizeShares } from '../../model/percentage'
import type { ServePartProps } from './serve-editor'
import { VariationDot } from './variation-dot'

/** One percentage per variation, with a running total. */
export function PercentageRollout({ form, flagIndex, path }: ServePartProps) {
  const variationIds = useVariationIds(form, flagIndex)

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Splits users across the variations. A user always gets the same
        variation.
      </p>
      {/* The total is a message about all of the rows, so it describes the
          group they form. */}
      <div
        role="group"
        aria-label="Percentage per variation"
        aria-describedby={fieldDomId(`${path}.percentages`)}
      >
        <ul className="space-y-2">
          {variationIds.map((variationId, index) => (
            <PercentageRow
              key={variationId}
              form={form}
              flagIndex={flagIndex}
              path={path}
              variationId={variationId}
              index={index}
            />
          ))}
        </ul>
      </div>
      <RolloutTotal form={form} path={path} variationIds={variationIds} />
    </div>
  )
}

interface PercentageRowProps extends ServePartProps {
  variationId: string
  index: number
}

/** Its own component, so a rename re-renders one row and not the list. */
function PercentageRow({
  form,
  flagIndex,
  path,
  variationId,
  index,
}: PercentageRowProps) {
  const label = useVariationLabel(form, flagIndex, variationId)

  return (
    <li className="flex items-start gap-2">
      <VariationDot index={index} />
      <span className="mt-1.5 min-w-0 flex-1 truncate font-mono text-sm">
        {label}
      </span>
      <form.AppField name={`${path}.percentages.${variationId}`}>
        {(share) => (
          // A variation added after the rollout was set up has no percentage
          // yet. That is said at once, on a field the user has not visited:
          // otherwise the new variation would be served to nobody, silently.
          <share.NumberField
            label={`Percentage for ${label}`}
            hideLabel
            showMessage="always"
            suffix="%"
            min={0}
            max={100}
            step={1}
            className="w-28"
          />
        )}
      </form.AppField>
    </li>
  )
}

interface RolloutTotalProps {
  form: FeatureFlagForm
  path: ServePath
  variationIds: readonly string[]
}

/** Live sum of the percentages, so reaching 100% takes no mental arithmetic. */
function RolloutTotal({ form, path, variationIds }: RolloutTotalProps) {
  const percentagesName = `${path}.percentages` as const
  // A string compares by value, so the line re-renders when its text changes.
  const status = useStore(form.store, (state) => {
    const summary = summarizeShares(
      getServe(state.values, path)?.percentages ?? {},
      variationIds,
    )
    if (summary.isComplete) return ''
    return (
      getFieldMessage(state.errorMap.onChange, percentagesName) ??
      `Total ${summary.total}%. Enter a percentage for every variation.`
    )
  })
  const isComplete = status === ''

  return (
    <p
      id={fieldDomId(percentagesName)}
      tabIndex={-1}
      className={cn(
        'flex items-center gap-1.5 rounded-sm text-xs',
        FOCUS_RING,
        isComplete ? 'text-muted-foreground' : 'text-destructive',
      )}
    >
      {isComplete ? (
        <CircleCheck aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      {isComplete ? 'Total 100%' : status}
    </p>
  )
}
