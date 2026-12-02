// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'

// Sequences of actions that once produced a wrong file, hid a problem or
// showed one in the wrong place. Each test is the reproduction of one report.

vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  // jsdom has no layout, so it does not implement scrolling to an element.
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

interface FlagJson {
  variations: Record<string, unknown>
  targeting?: { query: string }[]
  defaultRule: unknown
}

async function readPreviewText(): Promise<string> {
  return (await screen.findByTestId('preview')).textContent
}

async function readFlag(name = 'my-new-feature'): Promise<FlagJson> {
  const file = JSON.parse(await readPreviewText()) as {
    flags: Record<string, FlagJson>
  }
  return file.flags[name]
}

function type(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

function select(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

const ROW_HEIGHT = 40

/**
 * jsdom has no layout, so dnd-kit cannot tell which item is below which.
 * This gives every list item a row of its own, in document order.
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

/** A keyboard drag: pick up with Space, move with the arrows, drop with Space. */
async function dragWithKeyboard(handle: HTMLElement, keys: string[]) {
  // The keyboard sensor starts listening for arrow keys on the next tick.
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

/** The Serve select of the default rule; the first one belongs to rule 1. */
function defaultRuleServe(): HTMLElement {
  return screen.getAllByLabelText('Serve')[1]
}

const ATTRIBUTE_HINT = /Start with a letter and use only letters/

describe('variations', () => {
  it('names a new variation after the names as they are now', () => {
    render(<FeatureFlagEditor />)

    // The list only re-renders when its length changes, so the button must
    // not rely on the names it was rendered with.
    type(screen.getByLabelText('Variation 2 name'), 'variation_3')
    fireEvent.click(screen.getByRole('button', { name: 'Add variation' }))

    expect(
      screen.getByLabelText<HTMLInputElement>('Variation 3 name').value,
    ).toBe('variation_4')
    expect(screen.getByText('Valid')).toBeTruthy()
  })

  it('shows a duplicate name on the field that is being edited', () => {
    render(<FeatureFlagEditor />)

    const first = screen.getByLabelText('Variation 1 name')
    type(first, 'off')

    expect(
      screen.getByText(
        '"off" is used more than once. Variation names must be unique.',
      ),
    ).toBeTruthy()
    expect(first.getAttribute('aria-invalid')).toBe('true')
    // The other field of the pair has the same problem but was not touched.
    expect(
      screen.getByLabelText('Variation 2 name').getAttribute('aria-invalid'),
    ).toBeNull()
  })

  it('restores the values when the flag type is switched back', async () => {
    render(<FeatureFlagEditor />)

    select(screen.getByLabelText('Variation 1 value'), 'false')
    select(screen.getByLabelText('Variation 2 value'), 'true')
    select(screen.getByLabelText('Flag type'), 'number')
    type(screen.getByLabelText('Variation 1 value'), '10')
    expect((await readFlag()).variations).toEqual({ on: 10, off: 1 })

    select(screen.getByLabelText('Flag type'), 'boolean')
    expect((await readFlag()).variations).toEqual({ on: false, off: true })

    select(screen.getByLabelText('Flag type'), 'number')
    expect((await readFlag()).variations).toEqual({ on: 10, off: 1 })
  })
})

describe('when a problem is shown', () => {
  it('keeps a visible message when the row before it is removed', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    type(screen.getAllByLabelText('Attribute')[1], 'has space')
    expect(screen.getByText(ATTRIBUTE_HINT)).toBeTruthy()

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove condition' })[0],
    )

    // The condition is now the first row, under a new field name.
    expect(screen.getAllByLabelText('Attribute')).toHaveLength(1)
    expect(screen.getByText(ATTRIBUTE_HINT)).toBeTruthy()
  })

  it('keeps a row added after a passed check quiet', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    await screen.findByText('No problems found. The flag file is ready to use.')

    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))

    // The empty condition of the new rule is counted, not shouted about.
    expect(screen.getByText('2 problems')).toBeTruthy()
    expect(
      screen.queryByText('Enter the user attribute to check, e.g. group'),
    ).toBeNull()
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()
  })

  it('drops a listed problem once it is fixed and lists new ones on the next check', async () => {
    render(<FeatureFlagEditor />)

    type(screen.getByLabelText('Flag name'), '')
    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    const summary = await screen.findByRole('region', {
      name: 'Problems to fix',
    })
    expect(within(summary).getAllByRole('button')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(within(summary).getAllByRole('button')).toHaveLength(1)

    type(screen.getByLabelText('Flag name'), 'checkout')
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    const next = await screen.findByRole('region', { name: 'Problems to fix' })
    expect(
      within(next).getByText('Rule 2 › Condition 1 › Attribute'),
    ).toBeTruthy()
  })

  it('opens the flag of a listed problem and focuses the field', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    type(screen.getByLabelText('Flag name'), 'has space')
    fireEvent.click(screen.getByRole('button', { name: 'my-new-feature' }))
    expect(screen.getByLabelText<HTMLInputElement>('Flag name').value).toBe(
      'my-new-feature',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    const summary = await screen.findByRole('region', {
      name: 'Problems to fix',
    })
    fireEvent.click(
      within(summary).getByRole('button', { name: 'has space › Flag name' }),
    )

    const name = screen.getByLabelText<HTMLInputElement>('Flag name')
    expect(name.value).toBe('has space')
    await waitFor(() => expect(document.activeElement).toBe(name))
  })
})

describe('serve', () => {
  it('offers every variation and both rollouts in one select', async () => {
    render(<FeatureFlagEditor />)

    const serve = defaultRuleServe()
    expect(
      within(serve)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['on', 'off', 'A percentage rollout', 'A progressive rollout'])

    select(serve, 'variation:variation_on')
    expect((await readFlag()).defaultRule).toEqual({ variation: 'on' })
  })

  it('asks for the percentage of a variation added to a rollout', async () => {
    render(<FeatureFlagEditor />)

    select(defaultRuleServe(), 'percentage')
    type(screen.getByLabelText('Percentage for on'), '70')
    type(screen.getByLabelText('Percentage for off'), '30')
    fireEvent.click(screen.getByRole('button', { name: 'Add variation' }))

    // The new variation is not served to nobody without anyone saying so:
    // its field asks for a value although it was never visited.
    const added = screen.getByLabelText('Percentage for variation_3')
    expect(added.getAttribute('aria-invalid')).toBe('true')
    expect(
      screen.getByText('Total 100%. Enter a percentage for every variation.'),
    ).toBeTruthy()
    expect(screen.getByText('1 problem')).toBeTruthy()

    type(added, '0')
    expect(screen.getByText('Total 100%')).toBeTruthy()
    expect((await readFlag()).defaultRule).toEqual({
      percentage: { on: 70, off: 30, variation_3: 0 },
    })
  })

  it('keeps the percentages when the mode is switched away and back', async () => {
    render(<FeatureFlagEditor />)

    select(defaultRuleServe(), 'percentage')
    type(screen.getByLabelText('Percentage for on'), '70')
    type(screen.getByLabelText('Percentage for off'), '30')
    select(defaultRuleServe(), 'variation:variation_on')
    select(defaultRuleServe(), 'percentage')

    expect((await readFlag()).defaultRule).toEqual({
      percentage: { on: 70, off: 30 },
    })
  })

  it('does not call an incomplete total fine', () => {
    render(<FeatureFlagEditor />)

    select(defaultRuleServe(), 'percentage')
    type(screen.getByLabelText('Percentage for on'), '150')

    // The percentage itself is reported on its field; the total must not
    // show a tick meanwhile.
    expect(screen.getByText('Percentage cannot be above 100')).toBeTruthy()
    expect(
      screen.getByText('Total 50%. Enter a percentage for every variation.')
        .className,
    ).toContain('text-destructive')
  })

  it('offers a rollout only when there are two variations to roll between', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 2' }))

    expect(
      within(defaultRuleServe())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a variation', 'on'])
  })

  it('says at once when a progressive rollout loses its variation', () => {
    render(<FeatureFlagEditor />)

    select(defaultRuleServe(), 'progressive')
    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 2' }))

    // "off" was where the rollout ends. The select was never visited, but
    // the problem is the result of what the user just did.
    const end = screen.getByLabelText('End on variation')
    expect(end.getAttribute('aria-invalid')).toBe('true')
    expect(
      screen.getByText('Choose a variation', { selector: 'p' }),
    ).toBeTruthy()
  })

  it('rejects a progressive rollout that goes backwards', () => {
    render(<FeatureFlagEditor />)

    select(defaultRuleServe(), 'progressive')
    type(screen.getByLabelText('Start on percentage'), '80')
    type(screen.getByLabelText('End on percentage'), '20')

    expect(
      screen.getByText(
        'The rollout cannot end below where it starts. Enter 80 or more.',
      ),
    ).toBeTruthy()
  })
})

describe('after a check', () => {
  async function validate() {
    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    return screen.findByRole('region', { name: 'Problems to fix' })
  }

  it('shows a listed problem on its field in a flag that was not open', async () => {
    render(<FeatureFlagEditor />)

    // A second flag with an empty rule, left without visiting its fields.
    fireEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    fireEvent.click(screen.getByRole('button', { name: 'my-new-feature' }))

    const summary = await validate()
    fireEvent.click(
      within(summary).getByRole('button', {
        name: 'new-flag › Rule 1 › Condition 1 › Attribute',
      }),
    )

    const attribute = screen.getByLabelText('Attribute')
    expect(attribute.getAttribute('aria-invalid')).toBe('true')
    expect(
      screen.getByText('Enter the user attribute to check, e.g. group'),
    ).toBeTruthy()
  })

  it('keeps a listed problem on its field when a row before it is removed', async () => {
    render(<FeatureFlagEditor />)

    for (const key of ['owner', '', 'team']) {
      fireEvent.click(screen.getByRole('button', { name: 'Add metadata' }))
      const keys = screen.getAllByLabelText(/^Metadata \d+ key$/)
      // The empty key is left untouched on purpose.
      if (key !== '') type(keys[keys.length - 1], key)
    }
    const summary = await validate()
    expect(within(summary).getByText('Metadata 2 › Key')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove metadata 1' }))

    expect(within(summary).getByText('Metadata 1 › Key')).toBeTruthy()
    expect(
      screen.getByLabelText('Metadata 1 key').getAttribute('aria-invalid'),
    ).toBe('true')
    expect(screen.getByText('Enter a key, e.g. owner')).toBeTruthy()
  })

  it('does not open the list of problems because a row was removed', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add variation' }))
    type(screen.getByLabelText('Variation 1 name'), '')
    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 3' }))

    // The emptied name still shows its message, but nobody ran a check.
    expect(screen.getByText('Enter a variation name, e.g. on')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()
  })

  it('keeps the list pointing at the right rule after rules are reordered', async () => {
    render(<FeatureFlagEditor />)

    // Rule 2 is new and has an empty condition.
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    const summary = await validate()
    expect(
      within(summary).getByText('Rule 2 › Condition 1 › Attribute'),
    ).toBeTruthy()

    await dragWithKeyboard(
      screen.getByRole('button', { name: 'Reorder rule 1' }),
      ['ArrowDown'],
    )

    expect(
      within(summary).getByText('Rule 1 › Condition 1 › Attribute'),
    ).toBeTruthy()
    expect(within(summary).queryByText(/^Rule 2/)).toBeNull()
    expect(screen.getByText('2 problems')).toBeTruthy()
  })

  it('keeps the list pointing at the right condition after conditions are reordered', async () => {
    render(<FeatureFlagEditor />)

    // Condition 2 is new and empty.
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    const summary = await validate()
    expect(
      within(summary).getByText('Rule 1 › Condition 2 › Attribute'),
    ).toBeTruthy()

    await dragWithKeyboard(
      screen.getAllByRole('button', { name: 'Reorder condition' })[0],
      ['ArrowDown'],
    )

    expect(
      within(summary).getByText('Rule 1 › Condition 1 › Attribute'),
    ).toBeTruthy()
    expect(
      screen.getAllByLabelText('Attribute')[0].getAttribute('aria-invalid'),
    ).toBe('true')
  })
})

describe('reset', () => {
  it('forgets the variation values remembered for other flag types', async () => {
    render(<FeatureFlagEditor />)

    select(screen.getByLabelText('Flag type'), 'string')
    type(screen.getByLabelText('Variation 1 value'), 'hello')
    select(screen.getByLabelText('Flag type'), 'number')
    fireEvent.click(screen.getByRole('button', { name: 'Reset to example' }))

    select(screen.getByLabelText('Flag type'), 'string')
    expect((await readFlag()).variations).toEqual({ on: 'true', off: 'false' })

    select(screen.getByLabelText('Flag type'), 'number')
    expect((await readFlag()).variations).toEqual({ on: 0, off: 1 })
    expect(screen.getByText('Valid')).toBeTruthy()
  })
})

describe('queries', () => {
  it('suggests group and role as attributes', () => {
    render(<FeatureFlagEditor />)

    const attribute = screen.getByLabelText('Attribute')
    const list = document.getElementById(attribute.getAttribute('list') ?? '')
    expect(
      Array.from(list?.querySelectorAll('option') ?? []).map(
        (option) => option.value,
      ),
    ).toEqual(expect.arrayContaining(['group', 'role']))
  })

  it('accepts a pasted list with brackets', async () => {
    render(<FeatureFlagEditor />)

    select(screen.getByLabelText('Operator'), 'in')
    type(screen.getByLabelText('Value'), '["beta", "internal"]')

    expect((await readFlag()).targeting?.[0].query).toBe(
      "group in ['beta', 'internal']",
    )
    expect(screen.getByText('Valid')).toBeTruthy()
  })

  it('rejects a value that would add a condition of its own', () => {
    render(<FeatureFlagEditor />)

    type(screen.getByLabelText('Value'), '"beta" or key pr')

    expect(
      screen.getByText(
        'Remove double quotes, backslashes and line breaks from the value',
      ),
    ).toBeTruthy()
  })
})

describe('preview', () => {
  it('copies the document that is shown', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    render(<FeatureFlagEditor />)
    type(screen.getByLabelText('Flag name'), 'checkout')

    fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }))

    expect(await screen.findByText('Copied')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith(await readPreviewText())
    expect(JSON.parse(writeText.mock.calls[0][0] as string)).toHaveProperty(
      'flags.checkout',
    )
  })

  it('says what the GO Feature Flag format leaves out', () => {
    render(<FeatureFlagEditor />)

    // The example rule serves "on" to 50% of matching users.
    fireEvent.click(screen.getByRole('button', { name: 'GO Feature Flag' }))
    expect(
      screen.getByText(/1 rule serves its variation to a percentage/),
    ).toBeTruthy()

    type(screen.getByLabelText('Percentage of matching users'), '100')
    expect(
      screen.queryByText(/serves its variation to a percentage/),
    ).toBeNull()
  })

  it('offers the same flags as a file GO Feature Flag loads', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'GO Feature Flag' }))

    await waitFor(async () =>
      expect(JSON.parse(await readPreviewText())).toEqual({
        'my-new-feature': {
          variations: { on: true, off: false },
          targeting: [{ query: 'group == "beta"', variation: 'on' }],
          defaultRule: { variation: 'off' },
        },
      }),
    )
  })
})
