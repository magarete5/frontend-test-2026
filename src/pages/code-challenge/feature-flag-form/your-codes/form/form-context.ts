import { createFormHookContexts } from '@tanstack/react-form'

/**
 * Contexts that connect the form to its field components. Field components
 * read their own state through `useFieldContext`, so they never receive
 * `value`, `onChange` or `errors` as props.
 */
export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts()
