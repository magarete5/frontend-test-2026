// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'

// Monaco needs a real browser. The preview falls back to plain text until the
// editor has loaded, so the tests read that fallback instead.
vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

// Removing a flag and resetting ask for confirmation. Tests accept it unless
// they say otherwise.
beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function readPreview(): Promise<unknown> {
  const preview = await screen.findByTestId('preview')
  return JSON.parse(preview.textContent)
}

function type(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

describe('FeatureFlagEditor', () => {
  it('starts with the flag from expected.json', async () => {
    render(<FeatureFlagEditor />)

    expect(await readPreview()).toEqual({
      flags: {
        'my-new-feature': {
          variations: { on: true, off: false },
          targeting: [
            { query: "group == 'beta'", percentage: 50, variation: 'on' },
          ],
          defaultRule: { variation: 'off' },
        },
      },
    })
  })

  it('updates the preview while the form is edited', async () => {
    render(<FeatureFlagEditor />)

    type(screen.getByLabelText('Flag name'), 'checkout-v2')
    type(screen.getByLabelText('Variation 1 name'), 'enabled')
    fireEvent.click(screen.getByRole('switch', { name: 'Enabled' }))

    expect(await readPreview()).toEqual({
      flags: {
        'checkout-v2': {
          variations: { enabled: true, off: false },
          // The rule follows the rename because it references the variation
          // by id, not by name.
          targeting: [
            { query: "group == 'beta'", percentage: 50, variation: 'enabled' },
          ],
          defaultRule: { variation: 'off' },
          disable: true,
        },
      },
    })
  })

  it('builds nested groups and serializes them recursively', async () => {
    render(<FeatureFlagEditor />)

    // Root group -> nested group -> nested group.
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Add group' })[1])

    const attributes = screen.getAllByLabelText('Attribute')
    const values = screen.getAllByLabelText('Value')
    expect(attributes).toHaveLength(3)
    type(attributes[1], 'role')
    type(values[1], 'admin')
    type(attributes[2], 'age')
    type(values[2], '18')
    fireEvent.change(screen.getAllByLabelText('Operator')[2], {
      target: { value: 'ge' },
    })
    // Second group: combine with OR.
    fireEvent.click(screen.getAllByRole('button', { name: 'or' })[1])

    const output = (await readPreview()) as {
      flags: Record<string, { targeting: { query: string }[] }>
    }
    expect(output.flags['my-new-feature'].targeting[0].query).toBe(
      "group == 'beta' and (role == 'admin' or age >= 18)",
    )
  })

  it('shows a field error as soon as the field is edited', () => {
    render(<FeatureFlagEditor />)

    const name = screen.getByLabelText('Flag name')
    type(name, '')

    expect(
      screen.getByText('Enter a flag name, e.g. my-new-feature'),
    ).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('1 problem')).toBeTruthy()
  })

  it('reports an emptied group and hides the value for "is present"', () => {
    render(<FeatureFlagEditor />)

    fireEvent.change(screen.getByLabelText('Operator'), {
      target: { value: 'pr' },
    })
    expect(screen.queryByLabelText('Value')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Remove condition' }))
    expect(
      screen.getByText('This group is empty. Add a condition to it.'),
    ).toBeTruthy()
  })

  it('keeps reporting a problem after its field moves to another position', () => {
    render(<FeatureFlagEditor />)

    // The new, empty condition is invalid: no attribute and no value.
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    expect(screen.getByText('2 problems')).toBeTruthy()

    // Removing the first condition shifts the invalid one to its position,
    // which remounts its fields. The problems must still be counted.
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove condition' })[0],
    )
    expect(screen.getAllByLabelText('Attribute')).toHaveLength(1)
    expect(screen.getByText('2 problems')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    expect(
      screen.getByText('Enter the user attribute to check, e.g. group'),
    ).toBeTruthy()
    expect(screen.getByText('Enter a value to compare with')).toBeTruthy()
  })

  it('flags rules that lose their variation', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))

    const summary = screen.getByRole('region', { name: 'Problems to fix' })
    expect(
      within(summary).getByText('Rule 1 › Variation to serve'),
    ).toBeTruthy()
    expect(
      within(summary).getByText(/Choose the variation this rule serves/),
    ).toBeTruthy()
  })

  it('lists every problem after a failed submit and none after a valid one', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    expect(
      await screen.findByText(
        'No problems found. The flag file is ready to use.',
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()

    type(screen.getByLabelText('Flag name'), 'has space')
    type(screen.getByLabelText('Attribute'), '')
    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))

    const summary = await screen.findByRole('region', {
      name: 'Problems to fix',
    })
    expect(
      within(summary).getByText(
        'Fix 2 problems before the flag file can be used',
      ),
    ).toBeTruthy()
    expect(within(summary).getByText('Flag name')).toBeTruthy()
    expect(
      within(summary).getByText('Rule 1 › Condition 1 › Attribute'),
    ).toBeTruthy()
  })

  it('writes version, track events and metadata', async () => {
    render(<FeatureFlagEditor />)

    type(screen.getByLabelText('Version'), '1.2.0')
    fireEvent.click(screen.getByRole('switch', { name: 'Track events' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add metadata' }))
    type(screen.getByLabelText('Metadata 1 key'), 'owner')
    type(screen.getByLabelText('Metadata 1 value'), 'growth team')

    const output = (await readPreview()) as {
      flags: Record<string, Record<string, unknown>>
    }
    expect(output.flags['my-new-feature']).toMatchObject({
      trackEvents: false,
      version: '1.2.0',
      metadata: { owner: 'growth team' },
    })
  })

  it('serves a percentage rollout and checks that it adds up to 100', async () => {
    render(<FeatureFlagEditor />)

    // The second "Serve" select belongs to the default rule.
    fireEvent.change(screen.getAllByLabelText('Serve')[1], {
      target: { value: 'percentage' },
    })
    expect(screen.getByText('Total 100%')).toBeTruthy()

    let output = (await readPreview()) as {
      flags: Record<string, { defaultRule: unknown }>
    }
    expect(output.flags['my-new-feature'].defaultRule).toEqual({
      percentage: { on: 50, off: 50 },
    })

    type(screen.getByLabelText('Percentage for on'), '30')
    expect(
      screen.getByText('The percentages add up to 80%. They must total 100%.'),
    ).toBeTruthy()

    type(screen.getByLabelText('Percentage for off'), '70')
    expect(screen.getByText('Total 100%')).toBeTruthy()
    output = (await readPreview()) as typeof output
    expect(output.flags['my-new-feature'].defaultRule).toEqual({
      percentage: { on: 30, off: 70 },
    })
  })

  it('serves a progressive rollout with dates filled in', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.change(screen.getAllByLabelText('Serve')[1], {
      target: { value: 'progressive' },
    })
    // Choosing the mode fills in a start and an end, so it is valid at once.
    expect(screen.getByText('Valid')).toBeTruthy()

    type(screen.getByLabelText('Start on date'), '2026-12-01T09:00')
    type(screen.getByLabelText('End on date'), '2026-12-10T09:00')

    const output = (await readPreview()) as {
      flags: Record<
        string,
        { defaultRule: { progressiveRollout: Record<string, unknown> } }
      >
    }
    const rollout =
      output.flags['my-new-feature'].defaultRule.progressiveRollout
    expect(rollout.initial).toEqual({
      variation: 'on',
      percentage: 0,
      date: new Date('2026-12-01T09:00').toISOString(),
    })
    expect(rollout.end).toEqual({
      variation: 'off',
      percentage: 100,
      date: new Date('2026-12-10T09:00').toISOString(),
    })

    // An end before the start is reported on the end date.
    type(screen.getByLabelText('End on date'), '2026-11-01T09:00')
    expect(
      screen.getByText(
        'The rollout must end after it starts. Choose a later date.',
      ),
    ).toBeTruthy()
  })

  it('edits several flags and keeps their names unique', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    // The new flag is opened straight away.
    const name = screen.getByLabelText<HTMLInputElement>('Flag name')
    expect(name.value).toBe('new-flag')

    let output = (await readPreview()) as { flags: Record<string, unknown> }
    expect(Object.keys(output.flags)).toEqual(['my-new-feature', 'new-flag'])

    type(name, 'my-new-feature')
    expect(
      screen.getByText(
        '"my-new-feature" is used more than once. Flag names must be unique.',
      ),
    ).toBeTruthy()

    // The summary names the flag and leads back to it from another flag.
    fireEvent.click(screen.getByRole('button', { name: 'Validate file' }))
    const summary = await screen.findByRole('region', {
      name: 'Problems to fix',
    })
    fireEvent.click(
      screen.getAllByRole('button', { name: /my-new-feature/ })[0],
    )
    expect(screen.getByLabelText<HTMLInputElement>('Flag name').value).toBe(
      'my-new-feature',
    )
    // Both flags of the same name are listed, one entry each.
    expect(
      within(summary).getAllByText('my-new-feature › Flag name'),
    ).toHaveLength(2)

    fireEvent.click(
      screen.getAllByRole('button', { name: /my-new-feature/ })[1],
    )
    type(screen.getByLabelText('Flag name'), 'dark-mode')
    fireEvent.click(screen.getByRole('button', { name: 'Remove this flag' }))
    output = (await readPreview()) as typeof output
    expect(Object.keys(output.flags)).toEqual(['my-new-feature'])
  })

  it('adds and removes targeting rules', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(screen.getByRole('article', { name: 'Rule 2' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 1' }))
    expect(
      screen.getByText('No targeting rules. Every user gets the default rule.'),
    ).toBeTruthy()

    const output = (await readPreview()) as {
      flags: Record<string, Record<string, unknown>>
    }
    expect(output.flags['my-new-feature']).not.toHaveProperty('targeting')
  })

  it('negates a group and follows a change of flag type', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Not' }))
    fireEvent.change(screen.getByLabelText('Flag type'), {
      target: { value: 'number' },
    })

    const output = (await readPreview()) as {
      flags: Record<
        string,
        { variations: unknown; targeting: { query: string }[] }
      >
    }
    const flag = output.flags['my-new-feature']
    expect(flag.targeting[0].query).toBe("not (group == 'beta')")
    // "true" and "false" are not numbers, so they fall back to the defaults.
    expect(flag.variations).toEqual({ on: 0, off: 1 })
  })

  it('serves a percentage rollout from a targeting rule', async () => {
    render(<FeatureFlagEditor />)

    // The first "Serve" select belongs to rule 1.
    fireEvent.change(screen.getAllByLabelText('Serve')[0], {
      target: { value: 'percentage' },
    })
    type(screen.getByLabelText('Percentage for on'), '10')
    type(screen.getByLabelText('Percentage for off'), '90')

    const output = (await readPreview()) as {
      flags: Record<string, { targeting: unknown[] }>
    }
    expect(output.flags['my-new-feature'].targeting).toEqual([
      { query: "group == 'beta'", percentage: { on: 10, off: 90 } },
    ])
  })

  it('does not show errors on untouched fields when a neighbour is removed', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }))
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove condition' })[0],
    )

    // The empty condition is counted, but the user has not been near it yet.
    expect(screen.getByText('2 problems')).toBeTruthy()
    expect(
      screen.queryByText('Enter the user attribute to check, e.g. group'),
    ).toBeNull()
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()
  })

  it('leads from the problem count to the problems', () => {
    render(<FeatureFlagEditor />)

    // Removing a variation breaks a rule the user is not looking at.
    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 1' }))
    fireEvent.click(screen.getByRole('button', { name: /1 problem/ }))

    const summary = screen.getByRole('region', { name: 'Problems to fix' })
    expect(
      within(summary).getByText('Rule 1 › Variation to serve'),
    ).toBeTruthy()
    expect(
      screen.getByText('Choose the variation this rule serves'),
    ).toBeTruthy()
  })

  it('does not offer a flag file with problems for export', () => {
    render(<FeatureFlagEditor />)

    const copy = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Copy to clipboard',
    })
    const download = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Download',
    })
    expect(copy.disabled).toBe(false)

    type(screen.getByLabelText('Flag name'), '')
    expect(copy.disabled).toBe(true)
    expect(download.disabled).toBe(true)

    // The JSON Schema does not depend on the form, so it stays available.
    fireEvent.click(screen.getByRole('button', { name: 'JSON Schema' }))
    expect(copy.disabled).toBe(false)
  })

  it('shows the next flag when the first of several is removed', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    type(screen.getByLabelText('Flag name'), 'dark-mode')
    type(screen.getByLabelText('Variation 1 name'), 'dark')

    fireEvent.click(screen.getByRole('button', { name: 'my-new-feature' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove this flag' }))

    // The remaining flag takes the first position and is shown in full.
    expect(screen.getByLabelText<HTMLInputElement>('Flag name').value).toBe(
      'dark-mode',
    )
    expect(
      screen.getByLabelText<HTMLInputElement>('Variation 1 name').value,
    ).toBe('dark')
    expect(
      screen.getByText('No targeting rules. Every user gets the default rule.'),
    ).toBeTruthy()

    const output = (await readPreview()) as { flags: Record<string, unknown> }
    expect(Object.keys(output.flags)).toEqual(['dark-mode'])
  })

  it('asks before discarding work', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<FeatureFlagEditor />)

    type(screen.getByLabelText('Flag name'), 'checkout-v2')
    fireEvent.click(screen.getByRole('button', { name: 'Reset to example' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText<HTMLInputElement>('Flag name').value).toBe(
      'checkout-v2',
    )

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Reset to example' }))
    const output = (await readPreview()) as { flags: Record<string, unknown> }
    expect(Object.keys(output.flags)).toEqual(['my-new-feature'])
  })
})
