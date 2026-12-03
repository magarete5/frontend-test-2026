import { memo, useId, useRef } from 'react'
import { DndContext } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'

import { useRoleNames } from '../../form/access'
import {
  getQueryGroup,
  queryPaths,
  renameAfterTreeMove,
} from '../../form/query-paths'
import { renameRevealed } from '../../form/revealed-fields'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { moveNode } from '../../model/query-tree'
import { createAnnouncements, useSortableSensors } from '../dnd/sortable'
import {
  ATTRIBUTE_SUGGESTIONS,
  ATTRIBUTE_SUGGESTIONS_ID,
  ROLE_SUGGESTIONS_ID,
} from './attribute-suggestions'
import { pointerFirstCollision, resolveDropTarget } from './query-drop'
import { QueryGroupEditor } from './query-group-editor'

const ANNOUNCEMENTS = createAnnouncements('item')

interface QueryBuilderProps {
  form: FeatureFlagForm
  flagIndex: number
  ruleIndex: number
}

/**
 * The condition tree of one targeting rule.
 *
 * It owns the drag and drop context for the whole tree, which is what lets a
 * condition travel between groups at different depths. The move itself is a
 * pure function (`moveNode`); this component only feeds it the drop target
 * and writes the result back into the form.
 */
function QueryBuilderComponent({
  form,
  flagIndex,
  ruleIndex,
}: QueryBuilderProps) {
  const rootPath = queryPaths.rule(flagIndex, ruleIndex)
  const roleNames = useRoleNames()
  const sensors = useSortableSensors()
  // A stable id keeps dnd-kit's accessibility markup identical on the server
  // and the client.
  const dndId = useId()

  // The row that currently shows the drop line.
  const marked = useRef<Element | null>(null)

  /**
   * Draws a line where a node dragged in from another group will land. Rows
   * of the node's own group already move aside; rows of another group do
   * not, so without the line the landing place is a guess. The line is an
   * attribute set on the row's element, computed by the function that
   * decides the drop, so it cannot disagree with the result and it costs no
   * render.
   */
  function markDrop(event: DragEndEvent | null) {
    marked.current?.removeAttribute('data-drop')
    marked.current = null
    if (!event?.over) return

    const from: unknown = event.active.data.current?.sortable?.containerId
    const to: unknown = event.over.data.current?.sortable?.containerId
    if (to === undefined || from === to) return

    const target = resolveDropTarget(event)
    if (target?.kind !== 'node') return
    const row = Array.from(
      document.querySelectorAll<HTMLElement>('[data-sortable-id]'),
    ).find((element) => element.dataset.sortableId === target.id)
    row?.setAttribute('data-drop', target.after ? 'after' : 'before')
    marked.current = row ?? null
  }

  function handleDragEnd(event: DragEndEvent) {
    markDrop(null)
    const target = resolveDropTarget(event)
    const root = getQueryGroup(form.state.values, rootPath)
    if (!target || !root) return

    const next = moveNode(root, String(event.active.id), target)
    if (next === root) return
    // Every node behind the move gets a new path, and with it a new name.
    renameRevealed(form, renameAfterTreeMove(rootPath, root, next))
    form.setFieldValue(rootPath, next)
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={pointerFirstCollision}
      accessibility={{ announcements: ANNOUNCEMENTS }}
      onDragMove={markDrop}
      onDragOver={markDrop}
      onDragCancel={() => markDrop(null)}
      onDragEnd={handleDragEnd}
    >
      <QueryGroupEditor key={rootPath} form={form} path={rootPath} depth={0} />
      {/* One list per page is enough: only the first rule renders it. */}
      {ruleIndex === 0 ? (
        <>
          <datalist id={ATTRIBUTE_SUGGESTIONS_ID}>
            {ATTRIBUTE_SUGGESTIONS.map((attribute) => (
              <option key={attribute} value={attribute} />
            ))}
          </datalist>
          {/* The roles defined above the flags: a rule can target them by
              name without the name being typed from memory. */}
          <datalist id={ROLE_SUGGESTIONS_ID}>
            {roleNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </>
      ) : null}
    </DndContext>
  )
}

export const QueryBuilder = memo(QueryBuilderComponent)
