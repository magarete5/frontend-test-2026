import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'

/** Sets the value of a text input, a textarea or a select. */
export function type(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

/** The text of the preview, which the tests render without Monaco. */
export async function readPreviewText(): Promise<string> {
  return (await screen.findByTestId('preview')).textContent
}

const ROW_HEIGHT = 40

/**
 * jsdom has no layout: every element measures 0x0 at 0,0, so dnd-kit cannot
 * tell which item is below which. This gives every list item a row, in
 * document order; an item that contains other items spans their rows.
 */
export function stubListLayout() {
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

/**
 * A keyboard drag through dnd-kit's own sensor, the code path a keyboard
 * user takes: pick up with Space, move with the arrows, drop with Space.
 */
export async function dragWithKeyboard(handle: HTMLElement, keys: string[]) {
  // The sensor starts listening for the next key on the following tick.
  const nextTick = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

  stubListLayout()
  handle.focus()
  for (const code of ['Space', ...keys, 'Space']) {
    fireEvent.keyDown(handle, { code })
    await nextTick()
  }
}
