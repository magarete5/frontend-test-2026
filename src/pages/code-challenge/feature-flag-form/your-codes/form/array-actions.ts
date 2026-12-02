import { keepFocusAfterRemoval } from './field-feedback'
import {
  renameAfterMove,
  renameAfterRemoval,
  renameRevealed,
} from './revealed-fields'
import type { FeatureFlagForm } from './use-feature-flag-form'

/** Name of any array field of the form. */
type ArrayFieldName = Parameters<FeatureFlagForm['removeFieldValue']>[0]

/**
 * Array changes that validate the form once.
 *
 * Left to itself, TanStack Form re-validates every field an array change
 * moves, one at a time. Each of those runs executes the whole schema again,
 * and marks the field as touched, which shows errors on inputs the user has
 * not visited yet. The schema already covers the entire form, so a single run
 * is all that is needed.
 *
 * With `dontValidate` the change has nothing to wait for: the value and the
 * field state are already updated when the call returns, so the validation
 * that follows sees the new array. The component tests rely on this being
 * synchronous and would fail if it ever stopped being so.
 *
 * Both changes give the fields behind them new names, so the record of which
 * problems are shown is renamed with them (see `revealed-fields.ts`).
 */

export function removeArrayItem(
  form: FeatureFlagForm,
  name: ArrayFieldName,
  index: number,
) {
  renameRevealed(form, renameAfterRemoval(name, index), { carryTouched: true })
  void form.removeFieldValue(name, index, { dontValidate: true })
  void form.validate('change')
}

/**
 * Removes the row whose remove button was pressed, and keeps focus next to
 * where it was.
 */
export function removeRow(
  form: FeatureFlagForm,
  name: ArrayFieldName,
  index: number,
  button: HTMLElement,
) {
  keepFocusAfterRemoval(button)
  removeArrayItem(form, name, index)
}

export function moveArrayItem(
  form: FeatureFlagForm,
  name: ArrayFieldName,
  fromIndex: number,
  toIndex: number,
) {
  renameRevealed(form, renameAfterMove(name, fromIndex, toIndex))
  form.moveFieldValues(name, fromIndex, toIndex, { dontValidate: true })
  void form.validate('change')
}
