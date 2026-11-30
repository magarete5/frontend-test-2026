import { useRef, useState } from 'react'

import { useFeatureFlagForm } from '../form/use-feature-flag-form'
import type { FeatureFlagFormValues } from '../model/types'
import { JsonPreview } from './preview/json-preview'
import { DefaultRuleSection } from './sections/default-rule-section'
import { FlagDetailsSection } from './sections/flag-details-section'
import { TargetingSection } from './sections/targeting-section'
import { VariationsSection } from './sections/variations-section'
import { ErrorSummary } from './status/error-summary'
import { FormActions } from './status/form-actions'

/**
 * Composition root of the editor: creates the form and lays out the sections
 * next to the live preview.
 *
 * It subscribes to nothing in the form store. Sections are memoized and take
 * the stable `form` object, so each one re-renders only for the slice of
 * state it subscribes to itself.
 */
export function FeatureFlagEditor() {
  const [validatedValues, setValidatedValues] =
    useState<FeatureFlagFormValues | null>(null)
  const errorSummaryRef = useRef<HTMLDivElement>(null)

  const form = useFeatureFlagForm({
    onValid: setValidatedValues,
    // Wait for the summary to render, then move focus to it.
    onInvalid: () =>
      requestAnimationFrame(() => errorSummaryRef.current?.focus()),
  })

  function reset() {
    form.reset()
    setValidatedValues(null)
  }

  return (
    // Container queries: the layout follows the width the editor really has,
    // whether the app sidebar is open or collapsed.
    <div className="@container">
      <div className="grid items-start gap-5 @5xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <form
          noValidate
          className="@container space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <FlagDetailsSection form={form} />
          <VariationsSection form={form} />
          <TargetingSection form={form} />
          <DefaultRuleSection form={form} />
          <ErrorSummary form={form} ref={errorSummaryRef} />
          <FormActions
            form={form}
            validatedValues={validatedValues}
            onReset={reset}
          />
        </form>

        <aside className="h-[32rem] @5xl:sticky @5xl:top-4 @5xl:h-[calc(100dvh-2rem)]">
          <JsonPreview form={form} />
        </aside>
      </div>
    </div>
  )
}
