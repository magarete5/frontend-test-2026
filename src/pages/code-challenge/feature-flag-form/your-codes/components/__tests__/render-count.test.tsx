// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FeatureFlagEditor } from '../feature-flag-editor'

/**
 * How many components re-render for one keystroke.
 *
 * The counts come from the hook React DevTools uses: on every commit React
 * reports the fiber tree, and a component whose function ran carries the
 * "performed work" flag. Nothing in the editor is wrapped or mocked for this,
 * apart from Monaco, so the numbers are those of the real component tree.
 *
 * jsdom has no layout or paint, so this says nothing about milliseconds. It
 * pins the subscription design: which parts of the screen follow which part
 * of the form.
 */
const tracker = vi.hoisted(() => {
  const PERFORMED_WORK = 1
  // Function components, forwardRef and memo'd function components.
  const COMPONENT_TAGS = new Set([0, 11, 15])

  interface Fiber {
    tag: number
    flags: number
    type: unknown
    alternate: Fiber | null
    child: Fiber | null
    sibling: Fiber | null
  }

  const state = { recording: false, updates: new Map<string, number>() }

  function nameOf(fiber: Fiber): string {
    const component = fiber.type as {
      displayName?: string
      name?: string
      render?: { displayName?: string; name?: string }
    } | null
    return (
      component?.displayName ??
      component?.render?.displayName ??
      component?.render?.name ??
      component?.name ??
      'Anonymous'
    )
  }

  function visit(fiber: Fiber) {
    const previous = fiber.alternate
    if (
      previous !== null &&
      COMPONENT_TAGS.has(fiber.tag) &&
      (fiber.flags & PERFORMED_WORK) !== 0
    ) {
      const name = nameOf(fiber)
      state.updates.set(name, (state.updates.get(name) ?? 0) + 1)
    }
    // React reuses the child pointer of a subtree it skipped.
    if (previous === null || fiber.child !== previous.child) {
      for (let child = fiber.child; child; child = child.sibling) visit(child)
    }
  }

  let rendererCount = 0
  Object.assign(globalThis, {
    __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      isDisabled: false,
      supportsFiber: true,
      renderers: new Map<number, unknown>(),
      checkDCE() {},
      inject() {
        rendererCount += 1
        return rendererCount
      },
      onCommitFiberRoot(_id: number, root: { current: Fiber }) {
        if (state.recording) visit(root.current)
      },
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
    },
  })

  return {
    start() {
      state.updates = new Map()
      state.recording = true
    },
    stop(): Map<string, number> {
      state.recording = false
      return state.updates
    },
  }
})

vi.mock('../preview/monaco-viewer', () => ({
  default: function MonacoViewer({ value }: { value: string }) {
    return <pre data-testid="preview">{value}</pre>
  },
}))

afterEach(() => {
  cleanup()
})

/** Lets deferred updates (the preview) finish. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

function type(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}

/** Component updates caused by one action, by component name. */
async function updatesFor(action: () => void): Promise<Map<string, number>> {
  await settle()
  tracker.start()
  action()
  await settle()
  return tracker.stop()
}

/** Components that hold many fields: re-rendering one of them is the cost to avoid. */
const CONTAINERS = [
  'FeatureFlagEditor',
  'FlagDetailsSectionComponent',
  'VariationsSectionComponent',
  'VariationRowComponent',
  'TargetingSectionComponent',
  'TargetingRuleCardComponent',
  'QueryBuilderComponent',
  'QueryGroupEditorComponent',
  'QueryConditionRowComponent',
  'ServeEditorComponent',
  'DefaultRuleSectionComponent',
  'MetadataSectionComponent',
  'JsonPreviewComponent',
]

function renderedContainers(updates: Map<string, number>): string[] {
  return CONTAINERS.filter((name) => updates.has(name))
}

/** Two rules; rule 1 holds root > group > group with a condition at each level. */
async function renderNestedEditor() {
  render(<FeatureFlagEditor />)
  await screen.findByTestId('preview')

  fireEvent.click(screen.getAllByRole('button', { name: 'Add group' })[0])
  fireEvent.click(screen.getAllByRole('button', { name: 'Add group' })[1])
  fireEvent.click(screen.getByRole('button', { name: 'Add rule' }))
  const attributes = screen.getAllByLabelText('Attribute')
  const values = screen.getAllByLabelText('Value')
  expect(attributes).toHaveLength(4)
  attributes.forEach((attribute, index) => type(attribute, `attr${index}`))
  values.forEach((value, index) => type(value, `value${index}`))
  await settle()
  expect(screen.getByText('Valid')).toBeTruthy()
}

describe('re-renders per keystroke', () => {
  it('measures something: the tracker sees the components it is asked about', async () => {
    render(<FeatureFlagEditor />)
    await screen.findByTestId('preview')

    // Adding a rule must re-render the rule list. If this stays empty the
    // zeros asserted below would be meaningless.
    const updates = await updatesFor(() =>
      fireEvent.click(screen.getByRole('button', { name: 'Add rule' })),
    )
    expect(updates.has('TargetingSectionComponent')).toBe(true)
  })

  it('re-renders one field and the preview when the flag name is typed', async () => {
    await renderNestedEditor()
    const name = screen.getByLabelText('Flag name')
    type(name, 'checkout')

    const updates = await updatesFor(() => type(name, 'checkout-v2'))

    expect(renderedContainers(updates)).toEqual([])
    expect(updates.get('TextField')).toBe(1)
    expect(updates.has('MonacoViewer')).toBe(true)
  })

  it('re-renders no group, row or rule when a deeply nested value is typed', async () => {
    await renderNestedEditor()
    // The condition two groups down in rule 1.
    const deepValue = screen.getAllByLabelText('Value')[2]
    type(deepValue, 'a')

    const updates = await updatesFor(() => type(deepValue, 'ab'))

    expect(renderedContainers(updates)).toEqual([])
    expect(updates.get('TextField')).toBe(1)
  })

  it('does not re-render fields that have a problem when another field is typed in', async () => {
    await renderNestedEditor()
    // Four conditions, each with a visible problem on both of its inputs.
    for (const attribute of screen.getAllByLabelText('Attribute')) {
      type(attribute, '')
    }
    for (const value of screen.getAllByLabelText('Value')) type(value, '')
    await settle()
    expect(screen.getByText('8 problems')).toBeTruthy()
    const name = screen.getByLabelText('Flag name')
    type(name, 'checkout')

    const updates = await updatesFor(() => type(name, 'checkout-v2'))

    // With issue objects as field errors this was 9: the field being typed
    // in plus the eight that merely had a problem.
    expect(updates.get('TextField')).toBe(1)
    expect(renderedContainers(updates)).toEqual([])
  })

  it('re-renders only the places that print the name when a variation is renamed', async () => {
    await renderNestedEditor()
    const name = screen.getByLabelText('Variation 1 name')
    type(name, 'enabled')

    const updates = await updatesFor(() => type(name, 'enabled-v2'))

    expect(renderedContainers(updates)).toEqual([])
    // Two rules and the default rule each list the variations in a select.
    expect(updates.get('ServeSelect')).toBe(3)
    expect(updates.has('NumberField')).toBe(false)
  })

  it('re-renders only the group that received a new condition', async () => {
    await renderNestedEditor()
    const addButtons = screen.getAllByRole('button', { name: 'Add condition' })

    // The innermost group of rule 1 is the third of the four groups.
    const updates = await updatesFor(() => fireEvent.click(addButtons[2]))

    expect(updates.get('QueryGroupEditorComponent')).toBe(1)
    expect(updates.has('TargetingRuleCardComponent')).toBe(false)
    expect(updates.has('TargetingSectionComponent')).toBe(false)
  })
})
