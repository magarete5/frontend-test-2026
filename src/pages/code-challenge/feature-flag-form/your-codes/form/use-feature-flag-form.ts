import { createFormHook } from '@tanstack/react-form'

import {
  SegmentedField,
  SelectField,
  SwitchField,
  ToggleField,
} from '../components/fields/choice-fields'
import {
  NumberField,
  TextField,
  TextareaField,
} from '../components/fields/text-fields'
import { createExampleFlag } from '../model/defaults'
import { featureFlagSchema } from '../model/schema'
import type { FeatureFlagFormValues } from '../model/types'
import { fieldContext, formContext } from './form-context'

const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    TextareaField,
    NumberField,
    SelectField,
    SwitchField,
    SegmentedField,
    ToggleField,
  },
  formComponents: {},
})

const DEFAULT_VALUES: FeatureFlagFormValues = createExampleFlag()

interface UseFeatureFlagFormOptions {
  /** Called with the form values once they pass validation on submit. */
  onValid: (values: FeatureFlagFormValues) => void
  /** Called when a submit is rejected by validation. */
  onInvalid: () => void
}

/**
 * The single form instance behind the editor.
 *
 * One Zod schema validates the whole value on every change. TanStack Form
 * distributes the issues to the matching fields, so no field declares its own
 * validator and the rules live in `model/schema.ts` only.
 */
export function useFeatureFlagForm({
  onValid,
  onInvalid,
}: UseFeatureFlagFormOptions) {
  return useAppForm({
    defaultValues: DEFAULT_VALUES,
    validators: { onChange: featureFlagSchema },
    onSubmit: ({ value }) => onValid(value),
    onSubmitInvalid: onInvalid,
  })
}

export type FeatureFlagForm = ReturnType<typeof useFeatureFlagForm>
