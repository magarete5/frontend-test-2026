// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'
import { resolveDropTarget } from '../query-builder/query-drop'

vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

// Dragging is driven through dnd-kit's keyboard sensor, the same code path a
// keyboard user takes. Only reordering among siblings is tested this way:
// where a pointer drag lands depends on real geometry, which jsdom does not
// have. Those decisions are covered without a DOM, by the `resolveDropTarget`
// tests below and the `moveNode` tests in the model.

const ROW_HEIGHT = 40

/**
 * jsdom has no layout: every element measures 0x0 at 0,0, so dnd-kit cannot
 * tell which item is below which. This gives every list item a row, in
 * document order; an item that contains other items spans their rows.
 */
function stubListLayout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const rect = (top: number, height: number) => ({
        x: 0,
        y: top,
        top,
        left: 0,
        width: 400,
        height,
        right: 400,
        bottom: top + height,
        toJSON: () => ({}),
      })
      const item = this.closest('li')
      if (!item) return rect(0, 768)
      const rows = Array.from(document.querySelectorAll('li')).filter(
        (li) => !li.querySelector('li'),
      )
      const own = rows.filter((row) => item.contains(row))
      return rect(rows.indexOf(own[0]) * ROW_HEIGHT, own.length * ROW_HEIGHT)
    },
  )
}

/** The keyboard sensor starts listening for arrow keys on the next timer tick. */
async function nextTick() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function dragWithKeyboard(handle: HTMLElement, keys: string[]) {
  handle.focus()
  fireEvent.keyDown(handle, { code: 'Space' })
  await nextTick()
  for (const code of keys) {
    fireEvent.keyDown(handle, { code })
    await nextTick()
  }
  fireEvent.keyDown(handle, { code: 'Space' })
  await nextTick()
}

async function readFlag(): Promise<{
  targeting: { query: string; name?: string }[]
}> {
  const preview = await screen.findByTestId('preview')
  const file = JSON.parse(preview.textContent) as {
    flags: Record<string, { targeting: { query: string; name?: string }[] }>
  }
  return file.flags['my-new-feature']
}

function type(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

beforeEach(() => {
  stubListLayout()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('drag and drop with the keyboard', () => {
  it('moves a condition below its sibling', async () => {
    render(<FeatureFlagEditor />)
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    type(screen.getAllByLabelText('Attribute')[1], 'role')
    type(screen.getAllByLabelText('Value')[1], 'admin')
    expect((await readFlag()).targeting[0].query).toBe(
      "group == 'beta' and role == 'admin'",
    )

    await dragWithKeyboard(
      screen.getAllByRole('button', { name: 'Reorder condition' })[0],
      ['ArrowDown'],
    )

    expect((await readFlag()).targeting[0].query).toBe(
      "role == 'admin' and group == 'beta'",
    )
  })

  it('leaves the order alone when the drag is cancelled', async () => {
    render(<FeatureFlagEditor />)
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    type(screen.getAllByLabelText('Attribute')[1], 'role')
    type(screen.getAllByLabelText('Value')[1], 'admin')

    const handle = screen.getAllByRole('button', {
      name: 'Reorder condition',
    })[0]
    handle.focus()
    fireEvent.keyDown(handle, { code: 'Space' })
    await nextTick()
    fireEvent.keyDown(handle, { code: 'ArrowDown' })
    await nextTick()
    fireEvent.keyDown(handle, { code: 'Escape' })
    await nextTick()

    expect((await readFlag()).targeting[0].query).toBe(
      "group == 'beta' and role == 'admin'",
    )
  })

  it('moves a rule below the next rule', async () => {
    render(<FeatureFlagEditor />)
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    type(screen.getByLabelText('Rule 1 name'), 'first')
    type(screen.getByLabelText('Rule 2 name'), 'second')
    expect((await readFlag()).targeting.map((rule) => rule.name)).toEqual([
      'first',
      'second',
    ])

    await dragWithKeyboard(
      screen.getByRole('button', { name: 'Reorder rule 1' }),
      ['ArrowDown'],
    )

    expect((await readFlag()).targeting.map((rule) => rule.name)).toEqual([
      'second',
      'first',
    ])
    // The fields follow the rule to its new position.
    expect(screen.getByLabelText<HTMLInputElement>('Rule 1 name').value).toBe(
      'second',
    )
  })
})

type DragEnd = Parameters<typeof resolveDropTarget>[0]
const rect = (top: number, height = 40) => ({
  top,
  left: 0,
  width: 100,
  height,
  bottom: top + height,
  right: 100,
})
function dragEnd(options: {
  activeId: string
  over: { id: string; top: number; data?: Record<string, unknown> } | null
  draggedTop?: number | null
}): DragEnd {
  const translated =
    options.draggedTop == null ? null : rect(options.draggedTop)
  return {
    active: {
      id: options.activeId,
      rect: { current: { initial: null, translated } },
    },
    over: options.over && {
      id: options.over.id,
      rect: rect(options.over.top),
      data: { current: options.over.data },
    },
  } as unknown as DragEnd
}

describe('resolveDropTarget', () => {
  it('is nothing without a target or when dropped on itself', () => {
    expect(resolveDropTarget(dragEnd({ activeId: 'a', over: null }))).toBeNull()
    expect(
      resolveDropTarget(dragEnd({ activeId: 'a', over: { id: 'a', top: 0 } })),
    ).toBeNull()
  })

  it('targets the group when dropped on its empty placeholder', () => {
    expect(
      resolveDropTarget(
        dragEnd({
          activeId: 'a',
          over: { id: 'empty:g', top: 0, data: { emptyGroupId: 'g' } },
        }),
      ),
    ).toEqual({ kind: 'group', id: 'g' })
  })

  it('drops after the node when the dragged centre is below its centre', () => {
    const over = { id: 'b', top: 100 }
    expect(
      resolveDropTarget(dragEnd({ activeId: 'a', over, draggedTop: 101 })),
    ).toEqual({ kind: 'node', id: 'b', after: true })
    expect(
      resolveDropTarget(dragEnd({ activeId: 'a', over, draggedTop: 99 })),
    ).toEqual({ kind: 'node', id: 'b', after: false })
    expect(
      resolveDropTarget(dragEnd({ activeId: 'a', over, draggedTop: null })),
    ).toEqual({ kind: 'node', id: 'b', after: false })
  })
})
