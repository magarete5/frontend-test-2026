import { memo, useId } from 'react'
import { DndContext } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'

import { getQueryGroup, queryPaths } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { moveNode } from '../../model/query-tree'
import { useSortableSensors } from '../dnd/sortable'
import { pointerFirstCollision, resolveDropTarget } from './query-drop'
import { QueryGroupEditor } from './query-group-editor'

interface QueryBuilderProps {
  form: FeatureFlagForm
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
function QueryBuilderComponent({ form, ruleIndex }: QueryBuilderProps) {
  const rootPath = queryPaths.rule(ruleIndex)
  const sensors = useSortableSensors()
  // A stable id keeps dnd-kit's accessibility markup identical on the server
  // and the client.
  const dndId = useId()

  function handleDragEnd(event: DragEndEvent) {
    const target = resolveDropTarget(event)
    const root = getQueryGroup(form.state.values, rootPath)
    if (!target || !root) return

    const next = moveNode(root, String(event.active.id), target)
    if (next !== root) form.setFieldValue(rootPath, next)
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={pointerFirstCollision}
      onDragEnd={handleDragEnd}
    >
      <QueryGroupEditor key={rootPath} form={form} path={rootPath} depth={0} />
    </DndContext>
  )
}

export const QueryBuilder = memo(QueryBuilderComponent)
