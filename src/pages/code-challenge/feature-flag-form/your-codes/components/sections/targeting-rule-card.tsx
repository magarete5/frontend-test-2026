import { memo } from 'react'
import { Trash2 } from 'lucide-react'

import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'

import { getQueryGroup, queryPaths } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useVariationOptions } from '../../form/use-variation-options'
import { serializeQuery } from '../../model/query-serializer'
import { DragHandle } from '../dnd/sortable'
import { QueryBuilder } from '../query-builder/query-builder'

interface TargetingRuleCardProps {
  form: FeatureFlagForm
  index: number
}

function TargetingRuleCardComponent({ form, index }: TargetingRuleCardProps) {
  const variationOptions = useVariationOptions(form)
  const position = index + 1

  return (
    <article className="rounded-lg border border-border bg-background">
      <header className="flex items-start gap-2 border-b border-border p-2.5">
        <DragHandle label={`Reorder rule ${position}`} />
        <Badge variant="secondary" className="mt-1.5">
          Rule {position}
        </Badge>
        <form.AppField name={`targeting[${index}].name`}>
          {(field) => (
            <field.TextField
              label={`Rule ${position} name`}
              hideLabel
              placeholder="Rule name (optional)"
              className="flex-1"
            />
          )}
        </form.AppField>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remove rule ${position}`}
          title="Remove rule"
          onClick={() => void form.removeFieldValue('targeting', index)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </header>

      <div className="space-y-3 p-3">
        <RuleStepLabel>If the user matches</RuleStepLabel>
        <QueryBuilder form={form} ruleIndex={index} />
        <QueryPreview form={form} ruleIndex={index} />

        <RuleStepLabel>Then serve</RuleStepLabel>
        <div className="grid gap-2 @md:grid-cols-[minmax(0,1fr)_auto_7rem_auto] @md:items-start">
          <form.AppField name={`targeting[${index}].variationId`}>
            {(field) => (
              <field.SelectField
                label="Variation to serve"
                hideLabel
                options={variationOptions}
                placeholder="Select a variation"
              />
            )}
          </form.AppField>
          <span className="text-sm text-muted-foreground @md:mt-1.5">to</span>
          <form.AppField name={`targeting[${index}].percentage`}>
            {(field) => (
              <field.NumberField
                label="Percentage of matching users"
                hideLabel
                suffix="%"
                min={0}
                max={100}
                step={1}
              />
            )}
          </form.AppField>
          <span className="text-sm text-muted-foreground @md:mt-1.5">
            of matching users
          </span>
        </div>
      </div>
    </article>
  )
}

export const TargetingRuleCard = memo(TargetingRuleCardComponent)

function RuleStepLabel({ children }: { children: string }) {
  return (
    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </p>
  )
}

/** The query string this rule produces, updated as the tree changes. */
function QueryPreview({
  form,
  ruleIndex,
}: {
  form: FeatureFlagForm
  ruleIndex: number
}) {
  return (
    <form.Subscribe
      selector={(state) => {
        const root = getQueryGroup(state.values, queryPaths.rule(ruleIndex))
        return root ? serializeQuery(root) : ''
      }}
    >
      {(query) => (
        <p className="rounded-lg bg-muted px-3 py-2 font-mono text-xs break-words">
          <span className="text-muted-foreground select-none">query: </span>
          {query === '' ? (
            <span className="text-muted-foreground italic">
              add a condition to build the query
            </span>
          ) : (
            query
          )}
        </p>
      )}
    </form.Subscribe>
  )
}
