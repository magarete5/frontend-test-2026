import { closestCenter, pointerWithin } from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent } from '@dnd-kit/core'

import type { DropTarget } from '../../model/query-tree'

/** Data attached to the drop zone an empty group renders. */
export interface EmptyGroupDropData {
  emptyGroupId: string
}

/**
 * Groups are nested, so several drop targets overlap. What sits directly
 * under the pointer is the most specific one; keyboard drags have no pointer
 * and fall back to the closest target.
 */
export const pointerFirstCollision: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args)
  return underPointer.length > 0 ? underPointer : closestCenter(args)
}

/** Translates a finished drag into a move on the query tree. */
export function resolveDropTarget({
  active,
  over,
}: DragEndEvent): DropTarget | null {
  if (!over || over.id === active.id) return null

  const data = over.data.current as Partial<EmptyGroupDropData> | undefined
  if (data?.emptyGroupId) return { kind: 'group', id: data.emptyGroupId }

  const dragged = active.rect.current.translated
  const after = dragged
    ? dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2
    : false
  return { kind: 'node', id: String(over.id), after }
}
