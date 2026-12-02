import { createFormHook } from '@tanstack/react-form'

import {
  SegmentedField,
  SelectField,
  SwitchField,
  ToggleField,
} from './fields/choice-fields'
import {
  DateTimeField,
  PercentageField,
  TextField,
  TextareaField,
} from './fields/text-fields'
import { createExampleState } from '../model/defaults'
import type { EditorFormValues } from '../model/types'
import { fieldContext, formContext } from './form-context'
import { validateEditor } from './validate-editor'

const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    TextareaField,
    PercentageField,
    DateTimeField,
    SelectField,
    SwitchField,
    SegmentedField,
    ToggleField,
  },
  formComponents: {},
})

const DEFAULT_VALUES: EditorFormValues = createExampleState()

interface UseFeatureFlagFormOptions {
  /** Called with the form values once they pass validation on submit. */
  onValid: (values: EditorFormValues) => void
  /** Called when a submit is rejected by validation. */
  onInvalid: () => void
}

/**
 * The single form instance behind the editor. It holds every flag.
 *
 * One Zod schema validates the whole value on every change (see
 * `validate-editor.ts`). No field declares its own validator, so the rules
 * live in `model/schema.ts` only.
 */
export function useFeatureFlagForm({
  onValid,
  onInvalid,
}: UseFeatureFlagFormOptions) {
  return useAppForm({
    defaultValues: DEFAULT_VALUES,
    validators: { onChange: ({ value }) => validateEditor(value) },
    onSubmit: ({ value }) => onValid(value),
    onSubmitInvalid: onInvalid,
  })
}

export type FeatureFlagForm = ReturnType<typeof useFeatureFlagForm>
