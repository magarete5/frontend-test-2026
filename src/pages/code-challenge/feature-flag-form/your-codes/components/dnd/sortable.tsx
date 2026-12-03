import { createContext, useContext, useMemo } from 'react'
import type { ReactNode } from 'react'
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { Announcements, DraggableAttributes } from '@dnd-kit/core'
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'

import { cn } from '#/lib/utils'

import { useCan } from '../../form/access'
import { FOCUS_RING } from '../../form/fields/field-shell'

/**
 * Small wrappers around dnd-kit shared by the rule list and the condition
 * tree. `SortableItem` makes its child draggable; `DragHandle`, rendered
 * anywhere inside it, is the only part that starts a drag.
 */

interface DragHandleBinding {
  attributes: DraggableAttributes
  listeners: ReturnType<typeof useSortable>['listeners']
  setActivatorNodeRef: (element: HTMLElement | null) => void
}

const DragHandleContext = createContext<DragHandleBinding | null>(null)

/** Pointer drags start after a short move, so clicks still reach the inputs. */
export function useSortableSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
}

interface SortablePosition {
  index: number
  items: unknown[]
}

/** The part of a drag event's `active` and `over` that is read here. */
type DragItem = { data: { current?: unknown } } | null

/** Position of a sortable item, as dnd-kit attaches it to drag events. */
function describePosition(item: DragItem): string | null {
  const sortable = (
    item?.data.current as { sortable?: SortablePosition } | undefined
  )?.sortable
  return sortable
    ? `position ${sortable.index + 1} of ${sortable.items.length}`
    : null
}

/**
 * What a screen reader hears during a drag. dnd-kit's defaults read out the
 * internal ids of the items; these give the position instead.
 */
export function createAnnouncements(noun: string): Announcements {
  const at = (item: DragItem) => {
    const position = describePosition(item)
    return position ? ` at ${position}` : ''
  }

  return {
    onDragStart: ({ active }) => `Picked up the ${noun}${at(active)}.`,
    onDragOver: ({ over }) => {
      const position = describePosition(over)
      return position ? `Moved to ${position}.` : undefined
    },
    onDragEnd: ({ over }) => `Dropped the ${noun}${at(over)}.`,
    onDragCancel: () => `Moving the ${noun} was cancelled.`,
  }
}

interface SortableItemProps {
  id: string
  className?: string
  children: ReactNode
}

export function SortableItem({ id, className, children }: SortableItemProps) {
  const mayEditFlags = useCan('edit-flags')
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    // A role that may not edit flags cannot reorder them either. The
    // disabled fieldset stops clicks and the keyboard, not pointer drags.
    disabled: !mayEditFlags,
    // After a drop the form re-renders the list in its new order. Animating
    // from the old positions on top of that makes rows overlap for a moment.
    animateLayoutChanges: () => false,
  })

  const handle = useMemo(
    () => ({ attributes, listeners, setActivatorNodeRef }),
    [attributes, listeners, setActivatorNodeRef],
  )

  return (
    <li
      ref={setNodeRef}
      // Lets the tree mark where a node dragged in from another group lands.
      data-sortable-id={id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        // dnd-kit sets the transition inline; `!` lets the preference win.
        'motion-reduce:transition-none!',
        'data-[drop=after]:shadow-[0_2px_0_0_var(--primary)] data-[drop=before]:shadow-[0_-2px_0_0_var(--primary)]',
        className,
        isDragging && 'relative z-10 opacity-70',
      )}
    >
      <DragHandleContext.Provider value={handle}>
        {children}
      </DragHandleContext.Provider>
    </li>
  )
}

export function DragHandle({ label }: { label: string }) {
  const handle = useContext(DragHandleContext)
  if (!handle) return null

  return (
    <button
      type="button"
      ref={handle.setActivatorNodeRef}
      {...handle.attributes}
      {...handle.listeners}
      aria-label={label}
      title="Drag to reorder"
      // `!` on the cursors: the form gives every enabled button a pointer.
      className={cn(
        'flex h-8 w-6 shrink-0 cursor-grab! touch-none items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing!',
        FOCUS_RING,
      )}
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  )
}
