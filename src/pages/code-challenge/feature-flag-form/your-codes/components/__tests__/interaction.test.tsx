// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockInstance } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'

// What the editor does around an action: where focus goes, what it asks
// before discarding work, and what it says afterwards.

vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

let confirm: MockInstance<typeof window.confirm>

beforeEach(() => {
  confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** Focus is moved on the next animation frame, once the new rows exist. */
async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve))
  })
}

async function renderEditor() {
  render(<FeatureFlagEditor />)
  await screen.findByTestId('preview')
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>('button', { name })
}

describe('focus after adding', () => {
  it('moves to the attribute of a new condition', async () => {
    await renderEditor()

    fireEvent.click(button('Add condition'))
    await nextFrame()

    const attributes = screen.getAllByLabelText('Attribute')
    expect(attributes).toHaveLength(2)
    expect(document.activeElement).toBe(attributes[1])
  })

  it('moves into the first condition of a new group', async () => {
    await renderEditor()

    fireEvent.click(button('Add group'))
    await nextFrame()

    const group = screen.getByRole('group', { name: 'Group 2' })
    expect(document.activeElement).toBe(
      within(group).getByLabelText('Attribute'),
    )
  })

  it('moves to the name of a new variation and of a new rule', async () => {
    await renderEditor()

    fireEvent.click(button('Add variation'))
    await nextFrame()
    expect(document.activeElement).toBe(
      screen.getByLabelText('Variation 3 name'),
    )

    fireEvent.click(button('Add rule'))
    await nextFrame()
    expect(document.activeElement).toBe(screen.getByLabelText('Rule 2 name'))
  })
})

describe('focus after removing', () => {
  it('goes to the row that takes the place of a removed condition', async () => {
    await renderEditor()
    fireEvent.click(button('Add condition'))
    await nextFrame()

    const [first] = screen.getAllByRole('button', { name: 'Remove condition' })
    first.focus()
    fireEvent.click(first)
    await nextFrame()

    const remaining = screen.getAllByRole('button', {
      name: 'Remove condition',
    })
    expect(remaining).toHaveLength(1)
    expect(document.activeElement).toBe(remaining[0])
  })

  it('goes to the add button when the list is empty', async () => {
    await renderEditor()

    fireEvent.click(button('Remove condition'))
    await nextFrame()

    expect(
      screen.queryByRole('button', { name: 'Remove condition' }),
    ).toBeNull()
    expect(document.activeElement).toBe(button('Add condition'))
  })

  it('skips a remove button that is disabled', async () => {
    await renderEditor()

    // Two variations: after removing one, the other can no longer be removed.
    fireEvent.click(button('Remove variation 2'))
    await nextFrame()

    expect(button('Remove variation 1').disabled).toBe(true)
    expect(document.activeElement).toBe(button('Add variation'))
  })
})

describe('removing work asks first', () => {
  it('keeps a rule when the question is declined', async () => {
    await renderEditor()
    confirm.mockReturnValue(false)

    fireEvent.click(button('Remove rule 1'))

    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('article', { name: 'Rule 1' })).toBeTruthy()
  })

  it('asks before removing a group that holds several items', async () => {
    await renderEditor()
    fireEvent.click(button('Add group'))
    await nextFrame()
    const group = screen.getByRole('group', { name: 'Group 2' })

    // A second condition makes the group worth a question.
    fireEvent.click(
      within(group).getByRole('button', { name: 'Add condition' }),
    )
    await nextFrame()
    confirm.mockReturnValue(false)
    fireEvent.click(within(group).getByRole('button', { name: 'Remove group' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('group', { name: 'Group 2' })).toBeTruthy()

    confirm.mockReturnValue(true)
    fireEvent.click(within(group).getByRole('button', { name: 'Remove group' }))
    expect(screen.queryByRole('group', { name: 'Group 2' })).toBeNull()
  })

  it('removes a group with a single condition without asking', async () => {
    await renderEditor()
    fireEvent.click(button('Add group'))
    await nextFrame()

    fireEvent.click(button('Remove group'))

    expect(confirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('group', { name: 'Group 2' })).toBeNull()
  })
})

describe('serve select', () => {
  it('lists variations and rollouts as two groups', async () => {
    await renderEditor()

    const [serve] = screen.getAllByLabelText<HTMLSelectElement>('Serve')
    const groups = Array.from(serve.querySelectorAll('optgroup')).map(
      (group) => [
        group.label,
        Array.from(group.querySelectorAll('option')).map(
          (option) => option.textContent,
        ),
      ],
    )

    expect(groups).toEqual([
      ['Variation', ['on', 'off']],
      ['Rollout', ['A percentage rollout', 'A progressive rollout']],
    ])
  })
})

describe('export feedback', () => {
  it('says what was downloaded', async () => {
    await renderEditor()
    // jsdom implements neither object URLs nor navigation by link.
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    fireEvent.click(button('Download'))

    expect(screen.getByText('Downloaded flags.json')).toBeTruthy()
  })

  it('keeps a failed copy on screen with what to do instead', async () => {
    await renderEditor()
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })

    fireEvent.click(button('Copy to clipboard'))

    const message = await screen.findByText(
      'Could not copy. Select the text and copy it by hand.',
    )
    expect(message.className).not.toContain('sr-only')
  })
})
