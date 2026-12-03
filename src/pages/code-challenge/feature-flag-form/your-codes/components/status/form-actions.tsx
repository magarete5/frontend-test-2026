import { useStore } from '@tanstack/react-form'
import { CircleCheck, RotateCcw } from 'lucide-react'

import { Button } from '#/components/ui/button'

import { useAccess } from '../../form/access'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import type { EditorFormValues } from '../../model/types'

interface FormActionsProps {
  form: FeatureFlagForm
  /** The values that last passed validation, if any. */
  validatedValues: EditorFormValues | null
  onReset: () => void
}

export function FormActions({
  form,
  validatedValues,
  onReset,
}: FormActionsProps) {
  // Resetting discards every flag, like removing them one by one.
  const mayReset = useAccess().can('manage-flags')
  // Form values are replaced, never mutated, so reference equality tells
  // whether anything changed since the last successful validation.
  const isValidated = useStore(
    form.store,
    (state) => validatedValues !== null && state.values === validatedValues,
  )

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button
        type="button"
        variant="ghost"
        disabled={!mayReset}
        title={mayReset ? undefined : 'Your role may not reset the editor'}
        onClick={onReset}
      >
        <RotateCcw aria-hidden="true" />
        Reset to example
      </Button>

      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="text-sm">
          {isValidated ? (
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CircleCheck aria-hidden="true" className="size-4" />
              No problems found. The flag file is ready to use.
            </span>
          ) : null}
        </p>
        {/* Outline: the filled button is Download, in the preview. */}
        <Button type="submit" variant="outline">
          Validate file
        </Button>
      </div>
    </div>
  )
}
