import { useStore } from '@tanstack/react-form'

import { useFieldContext } from './form-context'
import { getFieldMessage } from './form-issues'
import { useIsRevealed } from './revealed-fields'

/** DOM id of a field's control, derived from its name so anything can focus it. */
export function fieldDomId(name: string): string {
  return `ff-${name.replace(/[^\w]+/g, '-').replace(/-$/, '')}`
}

/** Scrolls to a field's control and focuses it, if it is on screen. */
export function focusField(name: string) {
  const control = document.getElementById(fieldDomId(name))
  // `matchMedia` is missing in some environments (jsdom).
  const matchMedia = (window as Partial<Window>).matchMedia
  const reduceMotion =
    matchMedia?.call(window, '(prefers-reduced-motion: reduce)').matches ??
    false
  control?.scrollIntoView({
    block: 'center',
    behavior: reduceMotion ? 'auto' : 'smooth',
  })
  control?.focus({ preventScroll: true })
}

/**
 * Focuses the first control of an item that was just added, once React has
 * rendered it. The browser scrolls it into view, so a row added below the
 * fold is not missed and a keyboard user can type straight away.
 */
export function focusAddedField(name: string) {
  requestAnimationFrame(() => {
    document.getElementById(fieldDomId(name))?.focus()
  })
}

/**
 * Keeps focus near a row that is about to be removed. Without it focus falls
 * back to the page, and a keyboard user has to tab through the form again.
 * Call it before the removal, with the remove button that was pressed: focus
 * goes to the remove button of the row that takes its place, or to the
 * list's "add" button when the list is empty.
 */
export function keepFocusAfterRemoval(button: HTMLElement) {
  const item = button.closest('li')
  const neighbour = item?.nextElementSibling ?? item?.previousElementSibling
  // The list itself is unmounted when it becomes empty; its parent stays.
  const scope = item?.parentElement?.parentElement

  requestAnimationFrame(() => {
    const target =
      neighbour?.querySelector<HTMLElement>('[data-remove]:enabled') ??
      scope?.querySelector<HTMLElement>('[data-add]')
    target?.focus()
  })
}

/**
 * What a field should currently tell the user.
 *
 * The schema validates the whole form on every change, so an untouched field
 * can already have a problem. It is only shown once the user has interacted
 * with that field or asked for the problems to be listed (see
 * `revealed-fields.ts`), which keeps a fresh form and a freshly added row
 * quiet.
 *
 * The selector returns a string, so a field re-renders when its own message
 * changes and not whenever validation runs.
 */
export function useFieldFeedback(always = false) {
  const field = useFieldContext<unknown>()
  const { name } = field
  const isRevealed = useIsRevealed(field.form, name)
  const isShown = always || isRevealed || field.state.meta.isTouched

  const message = useStore(field.form.store, (state) =>
    isShown ? getFieldMessage(state.errorMap.onChange, name) : undefined,
  )

  return { id: fieldDomId(name), message }
}
