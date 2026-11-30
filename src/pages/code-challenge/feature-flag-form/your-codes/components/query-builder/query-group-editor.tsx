import { memo } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useStore } from '@tanstack/react-form'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { fieldDomId } from '../../form/field-feedback'
import { getFieldMessage } from '../../form/form-issues'
import { queryPaths } from '../../form/query-paths'
import type { QueryNodePath } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useQueryGroup } from '../../form/use-query-group'
import { createCondition, createGroup } from '../../model/defaults'
import { COMBINATORS } from '../../model/operators'
import { DragHandle, SortableItem } from '../dnd/sortable'
import { QueryConditionRow } from './query-condition-row'
import type { EmptyGroupDropData } from './query-drop'

const COMBINATOR_OPTIONS = COMBINATORS.map((combinator) => ({
  value: combinator,
  label: combinator,
}))

/** Left border color per nesting level, so depth is readable at a glance. */
const DEPTH_ACCENTS = [
  'border-l-sky-500',
  'border-l-violet-500',
  'border-l-amber-500',
  'border-l-emerald-500',
]

interface QueryGroupEditorProps {
  form: FeatureFlagForm
  /** Where this group lives in the form values. */
  path: QueryNodePath
  /** Absent for a rule's root group, which cannot be moved or removed. */
  parentPath?: QueryNodePath
  /** Position among the parent's children. */
  index?: number
  depth: number
}

/**
 * One group of the condition tree. It renders itself for nested groups, so
 * the tree can be any depth.
 *
 * Every node receives only its path. Each field then subscribes to its own
 * slice of the form, which is why typing in one condition re-renders that
 * input and nothing else, however large the tree is.
 */
function QueryGroupEditorComponent({
  form,
  path,
  parentPath,
  index = 0,
  depth,
}: QueryGroupEditorProps) {
  const { id, combinator, children } = useQueryGroup(form, path)
  const childrenPath = queryPaths.children(path)
  const emptyGroupError = useStore(form.store, (state) =>
    getFieldMessage(state.errorMap.onChange, childrenPath),
  )

  return (
    <div
      className={cn(
        'min-w-0 flex-1 space-y-2 rounded-lg border border-l-4 border-border bg-muted/40 p-2.5',
        DEPTH_ACCENTS[depth % DEPTH_ACCENTS.length],
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {parentPath ? <DragHandle label="Reorder group" /> : null}

        <form.AppField name={queryPaths.property(path, 'combinator')}>
          {(field) => (
            <field.SegmentedField
              label="Combine conditions with"
              options={COMBINATOR_OPTIONS}
            />
          )}
        </form.AppField>
        <form.AppField name={queryPaths.property(path, 'not')}>
          {(field) => (
            <field.ToggleField label="Negate this group" text="Not" />
          )}
        </form.AppField>

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => form.pushFieldValue(childrenPath, createCondition())}
          >
            <Plus aria-hidden="true" />
            Condition
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => form.pushFieldValue(childrenPath, createGroup())}
          >
            <Plus aria-hidden="true" />
            Group
          </Button>
          {parentPath ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remove group"
              title="Remove group"
              onClick={() =>
                void form.removeFieldValue(
                  queryPaths.children(parentPath),
                  index,
                )
              }
            >
              <Trash2 aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <SortableContext
        items={children.map((child) => child.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol className="space-y-2">
          {children.map((child, childIndex) => (
            <SortableItem
              key={child.id}
              id={child.id}
              className="flex items-start gap-2"
            >
              <span
                aria-hidden="true"
                className="mt-2.5 w-7 shrink-0 text-right text-[11px] leading-none font-semibold tracking-wide text-muted-foreground uppercase"
              >
                {childIndex === 0 ? '' : combinator}
              </span>
              {/* Keyed by path: a TanStack field is bound to its name, so a
                  node whose position changes gets fresh fields instead of
                  re-pointing the old ones at different data. */}
              {child.kind === 'group' ? (
                <QueryGroupEditor
                  key={queryPaths.child(path, childIndex)}
                  form={form}
                  path={queryPaths.child(path, childIndex)}
                  parentPath={path}
                  index={childIndex}
                  depth={depth + 1}
                />
              ) : (
                <QueryConditionRow
                  key={queryPaths.child(path, childIndex)}
                  form={form}
                  path={queryPaths.child(path, childIndex)}
                  parentPath={path}
                  index={childIndex}
                />
              )}
            </SortableItem>
          ))}
        </ol>
      </SortableContext>

      {children.length === 0 ? (
        <EmptyGroupDropZone
          groupId={id}
          domId={fieldDomId(childrenPath)}
          error={emptyGroupError}
        />
      ) : null}
    </div>
  )
}

export const QueryGroupEditor = memo(QueryGroupEditorComponent)

interface EmptyGroupDropZoneProps {
  groupId: string
  domId: string
  error: string | undefined
}

/** Placeholder of an empty group; also the target for dropping a node in. */
function EmptyGroupDropZone({
  groupId,
  domId,
  error,
}: EmptyGroupDropZoneProps) {
  const data: EmptyGroupDropData = { emptyGroupId: groupId }
  const { setNodeRef, isOver } = useDroppable({ id: `empty:${groupId}`, data })

  return (
    <p
      ref={setNodeRef}
      id={domId}
      tabIndex={-1}
      className={cn(
        'rounded-lg border border-dashed px-3 py-4 text-center text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        error
          ? 'border-destructive/60 text-destructive'
          : 'border-border text-muted-foreground',
        isOver && 'border-primary bg-primary/5 text-foreground',
      )}
    >
      {error ?? 'No conditions yet. Add one or drag a condition here.'}
    </p>
  )
}
