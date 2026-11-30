import { useStore } from '@tanstack/react-form'

import { useFieldContext } from './form-context'
import { getFieldMessage } from './form-issues'

/** DOM id of a field's control, derived from its name so anything can focus it. */
export function fieldDomId(name: string): string {
  return `ff-${name.replace(/[^\w]+/g, '-').replace(/-$/, '')}`
}

/**
 * What a field should currently tell the user.
 *
 * The schema validates the whole form on every change, so an untouched field
 * can already have a problem. It is only shown once the user has interacted
 * with that field or tried to submit, which keeps a fresh form quiet.
 *
 * The selector returns a string, so a field re-renders when its own message
 * changes and not whenever validation runs.
 */
export function useFieldFeedback() {
  const field = useFieldContext<unknown>()
  const { name } = field
  const isTouched = field.state.meta.isTouched

  const message = useStore(field.form.store, (state) =>
    isTouched || state.submissionAttempts > 0
      ? getFieldMessage(state.errorMap.onChange, name)
      : undefined,
  )

  return { id: fieldDomId(name), message }
}
