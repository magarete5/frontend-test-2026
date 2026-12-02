import { memo } from 'react'

import { Badge } from '#/components/ui/badge'

import { removeArrayItem } from '../../form/array-actions'
import { keepFocusAfterRemoval } from '../../form/field-feedback'
import { getQueryGroup, queryPaths } from '../../form/query-paths'
import { servePaths } from '../../form/serve-paths'
import { serializeQuery } from '../../model/query-serializer'
import { DragHandle } from '../dnd/sortable'
import { RemoveButton } from '../layout/remove-button'
import { QueryBuilder } from '../query-builder/query-builder'
import type { FlagSectionProps } from './flag-section-props'
import { ServeEditor } from './serve-editor'

interface TargetingRuleCardProps extends FlagSectionProps {
  /** Position of the rule within the flag. */
  index: number
}

function TargetingRuleCardComponent({
  form,
  flagIndex,
  index,
}: TargetingRuleCardProps) {
  const position = index + 1

  return (
    <article
      aria-label={`Rule ${position}`}
      className="rounded-lg border border-border bg-background"
    >
      <header className="flex items-start gap-2 border-b border-border p-3">
        <DragHandle label={`Reorder rule ${position}`} />
        {/* The order rules are checked in. Only the number: a rule's own
            name may also read "Rule 2", and stays with it when it moves. */}
        <Badge
          variant="secondary"
          className="mt-1.5 tabular-nums"
          title={`Checked in position ${position}`}
        >
          <span aria-hidden="true">#{position}</span>
          <span className="sr-only">Position {position}</span>
        </Badge>
        <form.AppField name={`flags[${flagIndex}].targeting[${index}].name`}>
          {(field) => (
            <field.TextField
              label={`Rule ${position} name`}
              hideLabel
              placeholder="Rule name (optional)"
              className="flex-1"
            />
          )}
        </form.AppField>
        <RemoveButton
          label={`Remove rule ${position}`}
          title="Remove rule"
          onClick={(event) => {
            // A rule holds a condition tree and a rollout; there is no undo.
            if (!window.confirm(`Remove rule ${position} and its conditions?`))
              return
            keepFocusAfterRemoval(event.currentTarget)
            removeArrayItem(form, `flags[${flagIndex}].targeting`, index)
          }}
        />
      </header>

      <div className="space-y-3 p-3">
        <RuleStepLabel>If the user matches</RuleStepLabel>
        <QueryBuilder form={form} flagIndex={flagIndex} ruleIndex={index} />
        <QueryPreview form={form} flagIndex={flagIndex} index={index} />

        <RuleStepLabel>Then serve</RuleStepLabel>
        <ServeEditor
          form={form}
          flagIndex={flagIndex}
          path={servePaths.rule(flagIndex, index)}
          shareName={servePaths.ruleShare(flagIndex, index)}
          hideLabel
        />
      </div>
    </article>
  )
}

export const TargetingRuleCard = memo(TargetingRuleCardComponent)

function RuleStepLabel({ children }: { children: string }) {
  return (
    // Extra room above the second step, so the two read as two groups.
    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase not-first:pt-2">
      {children}
    </p>
  )
}

/** The query string this rule produces, updated as the tree changes. */
function QueryPreview({ form, flagIndex, index }: TargetingRuleCardProps) {
  return (
    <form.Subscribe
      selector={(state) => {
        const root = getQueryGroup(
          state.values,
          queryPaths.rule(flagIndex, index),
        )
        return root ? serializeQuery(root) : ''
      }}
    >
      {(query) => (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs break-words">
          <span className="text-muted-foreground select-none">query: </span>
          {query === '' ? (
            // A new rule already has an empty condition row; what is missing
            // is its attribute.
            <span className="text-muted-foreground italic">
              enter an attribute to build the query
            </span>
          ) : (
            query
          )}
        </p>
      )}
    </form.Subscribe>
  )
}
