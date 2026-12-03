import { useStore } from '@tanstack/react-form'
import { CircleAlert, CircleCheck } from 'lucide-react'

import { cn } from '#/lib/utils'

import { fieldDomId } from '../../form/field-feedback'
import { FOCUS_RING } from '../../form/fields/field-shell'
import { getFieldMessage } from '../../form/form-issues'
import { getServe } from '../../form/serve-paths'
import type { ServePath } from '../../form/serve-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useVariationIds, useVariationLabel } from '../../form/use-flag-lists'
import { summarizeShares } from '../../model/percentage'
import type { ServePartProps } from './serve-editor'
import { VariationDot } from '../layout/building-blocks'

/** One percentage per variation, with a running total. */
export function PercentageRollout(part: ServePartProps) {
  const { form, flagIndex, path } = part
  const variationIds = useVariationIds(form, flagIndex)
  const percentagesName = `${path}.percentages` as const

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
        aria-describedby={fieldDomId(percentagesName)}
      >
        <ul className="space-y-2">
          {variationIds.map((variationId, index) => (
            <PercentageRow
              key={variationId}
              {...part}
              variationId={variationId}
              index={index}
            />
          ))}
        </ul>
      </div>
      <RolloutTotal
        form={form}
        path={path}
        name={percentagesName}
        variationIds={variationIds}
      />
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
        {(field) => (
          // A variation added after the rollout was set up has no percentage
          // yet. That is said at once, on a field the user has not visited:
          // otherwise the new variation would be served to nobody, silently.
          <field.PercentageField
            label={`Percentage for ${label}`}
            hideLabel
            showMessage="always"
          />
        )}
      </form.AppField>
    </li>
  )
}

interface RolloutTotalProps {
  form: FeatureFlagForm
  path: ServePath
  /** Name of the percentages as a whole: where their shared problem is. */
  name: string
  variationIds: readonly string[]
}

/** Live sum of the percentages, so reaching 100% takes no mental arithmetic. */
function RolloutTotal({ form, path, name, variationIds }: RolloutTotalProps) {
  // A string compares by value, so the line re-renders when its text changes.
  const status = useStore(form.store, (state) => {
    const summary = summarizeShares(
      getServe(state.values, path)?.percentages ?? {},
      variationIds,
    )
    if (summary.isComplete) return ''
    return (
      getFieldMessage(state.errorMap.onChange, name) ??
      `Total ${summary.total}%. Enter a percentage for every variation.`
    )
  })
  const isComplete = status === ''
  const Icon = isComplete ? CircleCheck : CircleAlert

  return (
    <p
      id={fieldDomId(name)}
      tabIndex={-1}
      className={cn(
        'flex items-center gap-1.5 rounded-sm text-xs',
        FOCUS_RING,
        isComplete ? 'text-muted-foreground' : 'text-destructive',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {isComplete ? 'Total 100%' : status}
    </p>
  )
}
