import { memo } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'

import { cn } from '#/lib/utils'

import { removeRow } from '../../form/array-actions'
import {
  fieldDomId,
  focusAddedField,
  useFieldMessage,
} from '../../form/field-feedback'
import { FOCUS_RING } from '../../form/fields/focus-ring'
import { queryPaths } from '../../form/query-paths'
import type { QueryNodePath } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useQueryGroup } from '../../form/use-query-group'
import { createCondition, createGroup } from '../../model/defaults'
import { COMBINATORS } from '../../model/operators'
import { DragHandle, SortableItem } from '../dnd/sortable'
import { AddButton } from '../layout/add-button'
import { RemoveButton } from '../layout/remove-button'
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
  const childrenName = queryPaths.children(path)
  const emptyGroupError = useFieldMessage(form, childrenName)
  const newChildPath = queryPaths.child(path, children.length)

  function removeGroup(button: HTMLElement) {
    if (!parentPath) return
    // A group can hold a whole subtree, and there is no undo.
    const question = `Remove this group and the ${children.length} items in it?`
    if (children.length > 1 && !window.confirm(question)) return
    removeRow(form, queryPaths.children(parentPath), index, button)
  }

  return (
    <div
      // Names the group, so the controls inside are announced with it: every
      // group has its own "Add condition" and every row its own "Attribute".
      role="group"
      aria-label={parentPath ? `Group ${index + 1}` : 'Conditions'}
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
          {(field) => <field.ToggleField text="Not" hint="Negate this group" />}
        </form.AppField>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <AddButton
            aria-label="Add condition"
            data-add=""
            onClick={() => {
              form.pushFieldValue(childrenName, createCondition())
              // The button is at the top of the group and the new row at
              // its end, possibly off screen.
              focusAddedField(queryPaths.property(newChildPath, 'field'))
            }}
          >
            Condition
          </AddButton>
          <AddButton
            aria-label="Add group"
            onClick={() => {
              form.pushFieldValue(childrenName, createGroup())
              // A new group starts with one empty condition.
              focusAddedField(
                queryPaths.property(queryPaths.child(newChildPath, 0), 'field'),
              )
            }}
          >
            Group
          </AddButton>
          {parentPath ? (
            <RemoveButton
              label="Remove group"
              size="icon-sm"
              onClick={(event) => removeGroup(event.currentTarget)}
            />
          ) : null}
        </div>
      </div>

      <SortableContext
        items={children.map((child) => child.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol className="space-y-2">
          {children.map((child, childIndex) => {
            // Also the key: a TanStack field is bound to its name, so a node
            // whose position changes gets fresh fields instead of re-pointing
            // the old ones at different data.
            const childPath = queryPaths.child(path, childIndex)
            const node = {
              form,
              path: childPath,
              parentPath: path,
              index: childIndex,
            }
            return (
              <SortableItem
                key={child.id}
                id={child.id}
                className="flex items-start gap-2"
              >
                <span
                  aria-hidden="true"
                  // Level with the middle of a condition row's inputs.
                  className="mt-4 w-7 shrink-0 text-right text-xs leading-none font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {childIndex === 0 ? '' : combinator}
                </span>
                {child.kind === 'group' ? (
                  <QueryGroupEditor
                    key={childPath}
                    {...node}
                    depth={depth + 1}
                  />
                ) : (
                  <QueryConditionRow key={childPath} {...node} />
                )}
              </SortableItem>
            )
          })}
        </ol>
      </SortableContext>

      {children.length === 0 ? (
        <EmptyGroupDropZone
          groupId={id}
          domId={fieldDomId(childrenName)}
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
        'rounded-lg border border-dashed px-3 py-4 text-center text-xs',
        FOCUS_RING,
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
