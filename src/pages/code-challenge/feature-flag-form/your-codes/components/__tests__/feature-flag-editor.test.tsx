// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'

// Monaco needs a real browser. The preview falls back to plain text until the
// editor has loaded, so the tests read that fallback instead.
vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

afterEach(cleanup)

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
    fireEvent.click(screen.getByRole('button', { name: 'Group' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Group' })[1])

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

    expect(screen.getByText('Flag name is required')).toBeTruthy()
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
      screen.getByText(
        'This group is empty. Add a condition or remove the group.',
      ),
    ).toBeTruthy()
  })

  it('keeps reporting a problem after its field moves to another position', () => {
    render(<FeatureFlagEditor />)

    // The new, empty condition is invalid: no attribute and no value.
    fireEvent.click(screen.getByRole('button', { name: 'Condition' }))
    expect(screen.getByText('2 problems')).toBeTruthy()

    // Removing the first condition shifts the invalid one to its position,
    // which remounts its fields. The problems must still be counted.
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove condition' })[0],
    )
    expect(screen.getAllByLabelText('Attribute')).toHaveLength(1)
    expect(screen.getByText('2 problems')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Validate flag' }))
    expect(
      screen.getByText('Enter the user attribute to check, e.g. group'),
    ).toBeTruthy()
    expect(screen.getByText('Enter a value to compare with')).toBeTruthy()
  })

  it('flags rules that lose their variation', () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove variation 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Validate flag' }))

    const summary = screen.getByRole('alert')
    expect(
      within(summary).getByText('Rule 1 › Variation to serve'),
    ).toBeTruthy()
    expect(
      within(summary).getByText(/Choose the variation this rule serves/),
    ).toBeTruthy()
  })

  it('lists every problem after a failed submit and none after a valid one', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Validate flag' }))
    expect(
      await screen.findByText('No problems found. The JSON is ready to use.'),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    type(screen.getByLabelText('Flag name'), 'has space')
    type(screen.getByLabelText('Attribute'), '')
    fireEvent.click(screen.getByRole('button', { name: 'Validate flag' }))

    const summary = await screen.findByRole('alert')
    expect(
      within(summary).getByText('Fix 2 problems before this flag can be used'),
    ).toBeTruthy()
    expect(within(summary).getByText('Flag name')).toBeTruthy()
    expect(
      within(summary).getByText('Rule 1 › Condition 1 › Attribute'),
    ).toBeTruthy()
  })

  it('adds and removes targeting rules', async () => {
    render(<FeatureFlagEditor />)

    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(screen.getByText('Rule 2')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 1' }))
    expect(
      screen.getByText(
        'No targeting rules. Every user gets the default variation.',
      ),
    ).toBeTruthy()

    const output = (await readPreview()) as {
      flags: Record<string, Record<string, unknown>>
    }
    expect(output.flags['my-new-feature']).not.toHaveProperty('targeting')
  })
})
