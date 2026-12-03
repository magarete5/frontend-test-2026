import { Fragment, useRef, useState } from 'react'
import { useStore } from '@tanstack/react-form'

import { AccessProvider, useAccess } from '../form/access'
import { focusField } from '../form/field-feedback'
import type { FormIssue } from '../form/form-issues'
import { clearRevealed, revealProblems } from '../form/revealed-fields'
import { useFeatureFlagForm } from '../form/use-feature-flag-form'
import type { EditorFormValues } from '../model/types'
import { AccessPanel } from './access/access-panel'
import { FlagTabs } from './flags/flag-tabs'
import { JsonPreview } from './preview/json-preview'
import { DefaultRuleSection } from './sections/default-rule-section'
import { FlagDetailsSection } from './sections/flag-details-section'
import { MetadataSection } from './sections/metadata-section'
import { TargetingSection } from './sections/targeting-section'
import { VariationsSection } from './sections/variations-section'
import { ErrorSummary } from './status/error-summary'
import { FormActions } from './status/form-actions'

/** The editor, with the roles that decide what may be changed in it. */
export function FeatureFlagEditor() {
  return (
    <AccessProvider>
      <EditorLayout />
    </AccessProvider>
  )
}

/**
 * Composition root of the editor: creates the form and lays out the sections
 * of the selected flag next to the live preview of the whole file.
 *
 * The only thing it reads from the form store is the id of the open flag.
 * Sections are memoized and take the stable `form` object, so each one
 * re-renders only for the slice of state it subscribes to itself.
 */
function EditorLayout() {
  const { can } = useAccess()
  const [activeFlagIndex, setActiveFlagIndex] = useState(0)
  const [resetCount, setResetCount] = useState(0)
  const [validatedValues, setValidatedValues] =
    useState<EditorFormValues | null>(null)
  const errorSummaryRef = useRef<HTMLElement>(null)

  const form = useFeatureFlagForm({
    onValid: (values) => {
      clearRevealed(form)
      setValidatedValues(values)
    },
    onInvalid: () => {
      // List every problem, show it on its field, then move focus to the
      // list once it has rendered.
      revealProblems(form)
      requestAnimationFrame(() => errorSummaryRef.current?.focus())
    },
  })
  const activeFlagId = useStore(
    form.store,
    (state) => state.values.flags.at(activeFlagIndex)?.id,
  )

  function reset() {
    const question = 'Discard all changes and start again from the example?'
    if (!window.confirm(question)) return

    form.reset()
    clearRevealed(form)
    // The example flag has a fixed id, so the count is what tells React that
    // the sections must start over, with nothing remembered from before.
    setResetCount((count) => count + 1)
    setActiveFlagIndex(0)
    setValidatedValues(null)
  }

  function goToIssue(issue: FormIssue) {
    // The control may belong to a flag that is not open: open it first and
    // focus once it has rendered.
    setActiveFlagIndex(issue.flagIndex)
    requestAnimationFrame(() => focusField(issue.name))
  }

  return (
    // Container queries: the layout follows the width the editor really has,
    // whether the app sidebar is open or collapsed. The preview moves beside
    // the form from 42rem on, which a 1024px window with the sidebar open
    // reaches, so the JSON is in view while the form is being edited.
    <div className="@container">
      <div className="grid items-start gap-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] @4xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @6xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <form
          noValidate
          // The template's buttons keep the default arrow; a pointer says
          // "this can be pressed" on the many small controls of the form.
          className="@container space-y-5 [&_button:enabled]:cursor-pointer"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <AccessPanel />

          <FlagTabs
            form={form}
            activeIndex={activeFlagIndex}
            onSelect={setActiveFlagIndex}
          />

          {/* A role that may not edit flags still sees them: a disabled
              fieldset turns off every control inside at once, with no
              per-field code and no extra render. */}
          <fieldset disabled={!can('edit-flags')} className="min-w-0 space-y-5">
            <legend className="sr-only">Flag settings</legend>
            {/* Keyed by flag and by reset: opening another flag, removing the
                open one or resetting mounts fresh fields bound to the flag's
                paths instead of re-pointing the current ones. */}
            <Fragment key={`${activeFlagId ?? activeFlagIndex}:${resetCount}`}>
              <FlagDetailsSection form={form} flagIndex={activeFlagIndex} />
              <VariationsSection form={form} flagIndex={activeFlagIndex} />
              <TargetingSection form={form} flagIndex={activeFlagIndex} />
              <DefaultRuleSection form={form} flagIndex={activeFlagIndex} />
              <MetadataSection form={form} flagIndex={activeFlagIndex} />
            </Fragment>
          </fieldset>

          <ErrorSummary
            form={form}
            ref={errorSummaryRef}
            onSelect={goToIssue}
          />
          <FormActions
            form={form}
            validatedValues={validatedValues}
            onReset={reset}
          />
        </form>

        <aside className="h-[32rem] @2xl:sticky @2xl:top-4 @2xl:h-[calc(100dvh-2rem)]">
          <JsonPreview form={form} />
        </aside>
      </div>
    </div>
  )
}
