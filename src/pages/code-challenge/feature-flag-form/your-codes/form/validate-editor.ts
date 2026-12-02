import { editorSchema } from '../model/schema'
import type { EditorFormValues } from '../model/types'

/** Field name -> messages. This is what `form.state.errorMap.onChange` holds. */
type FormErrorMap = Record<string, string[]>

/** `['flags', 0, 'name']` -> `flags[0].name`, the way TanStack Form names fields. */
function toFieldName(path: readonly PropertyKey[]): string {
  return path
    .map((segment) =>
      typeof segment === 'number' ? `[${segment}]` : String(segment),
    )
    .join('.')
    .replace(/\.\[/g, '[')
}

/**
 * The form's only validator: runs the schema and returns every problem as one
 * form-level error, keyed by field name.
 *
 * The schema could be handed to TanStack Form directly. It would then also
 * push the issues into each field's own state, as a fresh array on every run,
 * and a field with a problem would re-render on every keystroke anywhere in
 * the form. Nothing here needs field-level errors: every place that shows a
 * problem selects its own message, a string, from this map (see
 * `form-issues.ts`), so it re-renders when that message changes and not
 * otherwise.
 */
export function validateEditor(
  value: EditorFormValues,
): FormErrorMap | undefined {
  const result = editorSchema.safeParse(value)
  if (result.success) return undefined

  const errors: FormErrorMap = {}
  for (const issue of result.error.issues) {
    const messages = (errors[toFieldName(issue.path)] ??= [])
    if (!messages.includes(issue.message)) messages.push(issue.message)
  }
  return errors
}
