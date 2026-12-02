import { useSyncExternalStore } from 'react'

/**
 * Which problems are shown on their field.
 *
 * The schema validates the whole form on every change, so a field the user
 * has not visited can already have a problem. Its message is shown once the
 * field was touched, or once it was *checked*: listed by a check the user ran
 * ("Validate file" or the problems badge). A form wide "was submitted" flag
 * would not do, because every row added afterwards would turn red before the
 * user has typed in it.
 *
 * Both are tied to field names, and a field name is a position: removing or
 * moving an array item gives the items around it new names. This module
 * keeps two sets of names and renames them along with the fields:
 *
 * - `checked`: named by the last check. The error summary lists these.
 * - `carried`: fields that were touched and then moved to a new name by a
 *   removal. TanStack Form's own touched flag does not follow them.
 */

type Listener = () => void

interface RevealStore {
  checked: ReadonlySet<string>
  carried: ReadonlySet<string>
  subscribe: (listener: Listener) => () => void
  notify: () => void
}

/**
 * The part of the form this module reads. The store object is the identity
 * of a form: `useAppForm` returns a wrapper around the form API, while a
 * field holds the API itself, but both expose the same store.
 */
interface RevealableForm {
  store: object
  state: {
    errorMap: { onChange?: unknown }
    fieldMeta: Record<string, { isTouched?: boolean } | undefined>
  }
}

/** Maps a field name to its new name, or to `null` when the field is gone. */
export type FieldRename = (name: string) => string | null

const NO_NAMES: ReadonlySet<string> = new Set()
const stores = new WeakMap<object, RevealStore>()

function storeOf(form: { store: object }): RevealStore {
  let store = stores.get(form.store)
  if (!store) {
    const listeners = new Set<Listener>()
    store = {
      checked: NO_NAMES,
      carried: NO_NAMES,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      notify: () => listeners.forEach((listener) => listener()),
    }
    stores.set(form.store, store)
  }
  return store
}

function renameAll(names: Iterable<string>, rename: FieldRename): Set<string> {
  const renamed = new Set<string>()
  for (const name of names) {
    const next = rename(name)
    if (next !== null) renamed.add(next)
  }
  return renamed
}

/** Marks every problem the form has right now as checked. */
export function revealProblems(form: RevealableForm) {
  const errorMap = form.state.errorMap.onChange
  const store = storeOf(form)
  store.checked = new Set(
    typeof errorMap === 'object' && errorMap !== null
      ? Object.keys(errorMap)
      : [],
  )
  store.notify()
}

/** Forgets everything, e.g. after a reset or a check that found nothing. */
export function clearRevealed(form: { store: object }) {
  const store = storeOf(form)
  store.checked = NO_NAMES
  store.carried = NO_NAMES
  store.notify()
}

/**
 * Follows a change that gives fields new names. With `carryTouched`, fields
 * that are touched right now keep showing their message under the new name;
 * that is needed for removals, where TanStack Form drops the touched flag of
 * the fields it shifts.
 */
export function renameRevealed(
  form: RevealableForm,
  rename: FieldRename,
  { carryTouched = false } = {},
) {
  const store = storeOf(form)
  const touched = carryTouched
    ? Object.entries(form.state.fieldMeta)
        .filter(([name, meta]) => meta?.isTouched && rename(name) !== name)
        .map(([name]) => name)
    : []

  store.checked = renameAll(store.checked, rename)
  store.carried = renameAll([...store.carried, ...touched], rename)
  store.notify()
}

/** Reads `prefix[index]rest` apart; `null` for names outside the array. */
function splitArrayName(
  name: string,
  arrayName: string,
): { index: number; rest: string } | null {
  const prefix = `${arrayName}[`
  if (!name.startsWith(prefix)) return null
  const close = name.indexOf(']', prefix.length)
  return {
    index: Number(name.slice(prefix.length, close)),
    rest: name.slice(close + 1),
  }
}

/** New names after `arrayName[removedIndex]` is removed. */
export function renameAfterRemoval(
  arrayName: string,
  removedIndex: number,
): FieldRename {
  return (name) => {
    const item = splitArrayName(name, arrayName)
    if (!item || item.index < removedIndex) return name
    if (item.index === removedIndex) return null
    return `${arrayName}[${item.index - 1}]${item.rest}`
  }
}

/** New names after an item of `arrayName` moves from one index to another. */
export function renameAfterMove(
  arrayName: string,
  fromIndex: number,
  toIndex: number,
): FieldRename {
  const low = Math.min(fromIndex, toIndex)
  const high = Math.max(fromIndex, toIndex)
  // Everything between the two positions shifts one step towards the gap.
  const step = fromIndex < toIndex ? -1 : 1

  return (name) => {
    const item = splitArrayName(name, arrayName)
    if (!item || item.index < low || item.index > high) return name
    const index = item.index === fromIndex ? toIndex : item.index + step
    return `${arrayName}[${index}]${item.rest}`
  }
}

/** Whether a field shows its problem without having been touched. */
export function useIsRevealed(form: { store: object }, name: string): boolean {
  const store = storeOf(form)
  const read = () => store.checked.has(name) || store.carried.has(name)
  return useSyncExternalStore(store.subscribe, read, read)
}

/** The names the last check listed. The set is replaced, never mutated. */
export function useCheckedNames(form: { store: object }): ReadonlySet<string> {
  const store = storeOf(form)
  const read = () => store.checked
  return useSyncExternalStore(store.subscribe, read, read)
}
