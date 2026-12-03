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
import { readPreviewText, type } from './helpers'

// Roles decide what the person using the editor may do. Switching the role
// is how these tests check that the editor follows it.

vi.mock('../preview/monaco-viewer', () => ({
  default: ({ value }: { value: string }) => (
    <pre data-testid="preview">{value}</pre>
  ),
}))

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function renderEditor() {
  render(<FeatureFlagEditor />)
  await screen.findByTestId('preview')
}

function actAs(roleName: string) {
  const select = screen.getByLabelText<HTMLSelectElement>(
    'Preview the editor as',
  )
  const option = within(select).getByRole<HTMLOptionElement>('option', {
    name: roleName,
  })
  type(select, option.value)
}

/** Also true for a control inside a disabled fieldset, unlike `.disabled`. */
function isDisabled(element: Element): boolean {
  return element.matches(':disabled')
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>('button', { name })
}

describe('acting as a role', () => {
  it('starts as admin, who may do everything', async () => {
    await renderEditor()

    expect(isDisabled(screen.getByLabelText('Flag name'))).toBe(false)
    expect(isDisabled(button('Add flag'))).toBe(false)
    expect(isDisabled(button('Reset to example'))).toBe(false)
    expect(isDisabled(button('Download'))).toBe(false)
  })

  it('lets a viewer read and export, but not change anything', async () => {
    await renderEditor()
    actAs('viewer')

    expect(isDisabled(screen.getByLabelText('Flag name'))).toBe(true)
    expect(isDisabled(button('Add rule'))).toBe(true)
    expect(isDisabled(button('Add flag'))).toBe(true)
    expect(isDisabled(button('Reset to example'))).toBe(true)
    expect(isDisabled(button('Add role'))).toBe(true)
    expect(isDisabled(button('Download'))).toBe(false)
    // Checking the file changes nothing, so it stays available.
    expect(isDisabled(button('Validate file'))).toBe(false)
    expect(
      screen.getByText('This role may: export. Everything else is read only.'),
    ).toBeTruthy()
  })

  it('lets an editor change flags but not add, remove or reset them', async () => {
    await renderEditor()
    actAs('editor')

    const name = screen.getByLabelText<HTMLInputElement>('Flag name')
    expect(isDisabled(name)).toBe(false)
    type(name, 'checkout')
    expect(JSON.parse(await readPreviewText())).toHaveProperty('flags.checkout')

    expect(isDisabled(button('Add flag'))).toBe(true)
    expect(isDisabled(button('Remove this flag'))).toBe(true)
    expect(isDisabled(button('Reset to example'))).toBe(true)
  })

  it('blocks export for a role without the permission', async () => {
    await renderEditor()
    type(screen.getByLabelText('Name of role viewer'), 'guest')
    fireEvent.click(screen.getByRole('checkbox', { name: 'guest may export' }))
    actAs('guest')

    expect(isDisabled(button('Download'))).toBe(true)
    expect(isDisabled(button('Copy to clipboard'))).toBe(true)
    expect(
      screen.getByText(
        'This role cannot change anything. Everything else is read only.',
      ),
    ).toBeTruthy()
  })
})

describe('managing roles', () => {
  it('adds a role with its own permissions', async () => {
    await renderEditor()

    fireEvent.click(button('Add role'))
    type(screen.getByLabelText('Name of role unnamed role 4'), 'support')
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'support may edit flags' }),
    )
    actAs('support')

    expect(isDisabled(screen.getByLabelText('Flag name'))).toBe(false)
    expect(isDisabled(button('Add flag'))).toBe(true)
  })

  it('says what is wrong with a role name', async () => {
    await renderEditor()

    type(screen.getByLabelText('Name of role editor'), 'admin')

    expect(
      screen.getByText(
        '"admin" is used more than once. Role names must be unique.',
      ),
    ).toBeTruthy()
  })

  it('keeps one role that may manage roles', async () => {
    await renderEditor()

    const manage = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'admin may manage roles',
    })
    expect(isDisabled(manage)).toBe(true)
    expect(isDisabled(button('Remove role admin'))).toBe(true)

    // Once another role may manage roles, admin may give it up.
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'editor may manage roles' }),
    )
    expect(isDisabled(manage)).toBe(false)
  })

  it('falls back to another role when the active one is removed', async () => {
    await renderEditor()
    actAs('viewer')
    actAs('admin')

    fireEvent.click(button('Remove role viewer'))

    expect(screen.queryByRole('option', { name: 'viewer' })).toBeNull()
    expect(
      screen.getByLabelText<HTMLSelectElement>('Preview the editor as').value,
    ).toBe('role_admin')
  })

  it('does not put roles into the flag file', async () => {
    await renderEditor()
    fireEvent.click(button('Add role'))

    expect(await readPreviewText()).not.toContain('role_')
  })
})

describe('targeting a role', () => {
  it('offers the role names as values of a role condition', async () => {
    await renderEditor()
    fireEvent.click(button('Add role'))
    type(screen.getByLabelText('Name of role unnamed role 4'), 'support')

    const roleNames = Array.from(
      document.querySelectorAll('#ff-role-suggestions option'),
    ).map((option) => option.getAttribute('value'))
    expect(roleNames).toEqual(['admin', 'editor', 'viewer', 'support'])

    const value = screen.getByLabelText('Value')
    expect(value.getAttribute('list')).toBeNull()
    type(screen.getByLabelText('Attribute'), 'role')
    expect(value.getAttribute('list')).toBe('ff-role-suggestions')

    type(value, 'support')
    expect(await readPreviewText()).toContain("role == 'support'")
  })

  it('leaves out a role whose name is not valid', async () => {
    await renderEditor()
    type(screen.getByLabelText('Name of role viewer'), 'Bad Name')

    const roleNames = Array.from(
      document.querySelectorAll('#ff-role-suggestions option'),
    ).map((option) => option.getAttribute('value'))
    expect(roleNames).toEqual(['admin', 'editor'])
  })

  it('notices a rule that targets a role nobody defined', async () => {
    await renderEditor()
    const notice = 'No role named support yet.'
    type(screen.getByLabelText('Attribute'), 'role')
    type(screen.getByLabelText('Value'), 'support')
    expect(screen.getByText(notice)).toBeTruthy()

    fireEvent.click(button('Add role'))
    type(screen.getByLabelText('Name of role unnamed role 4'), 'support')
    expect(screen.queryByText(notice)).toBeNull()
    // Only a notice: the flag file is still written.
    expect(await readPreviewText()).toContain("role == 'support'")
  })
})

describe('after review', () => {
  it('does not check the flags when Enter is pressed in a role name', async () => {
    await renderEditor()
    type(screen.getByLabelText('Name of role editor'), '')
    const name = screen.getByLabelText('Name of role unnamed role 2')

    fireEvent.keyDown(name, { key: 'Enter', code: 'Enter' })
    fireEvent.submit(name)

    // The roles panel is not inside the flag form, so nothing was listed.
    expect(screen.queryByRole('region', { name: 'Problems to fix' })).toBeNull()
  })

  it('tells a viewer why the flags cannot be changed', async () => {
    await renderEditor()
    actAs('viewer')

    expect(
      screen.getByText(/Read only: this role may not edit flags/),
    ).toBeTruthy()
  })

  it('does not let a viewer start a drag', async () => {
    await renderEditor()
    actAs('viewer')

    expect(button('Reorder rule 1').getAttribute('aria-disabled')).toBe('true')
    expect(button('Reorder condition').getAttribute('aria-disabled')).toBe(
      'true',
    )
  })

  it('hands the editor to a role that may still manage roles', async () => {
    await renderEditor()
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'viewer may manage roles' }),
    )

    fireEvent.click(button('Remove role admin'))

    expect(
      screen.getByLabelText<HTMLSelectElement>('Preview the editor as').value,
    ).toBe('role_viewer')
    expect(isDisabled(button('Add role'))).toBe(false)
  })
})
