import type { Ref } from 'react'
import { useStore } from '@tanstack/react-form'
import { CircleAlert } from 'lucide-react'

import { fieldDomId } from '../../form/field-feedback'
import { collectIssues, sameIssues } from '../../form/form-issues'
import type { FormIssue } from '../../form/form-issues'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'

const NO_ISSUES: FormIssue[] = []

function focusField(name: string) {
  const control = document.getElementById(fieldDomId(name))
  control?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  control?.focus({ preventScroll: true })
}

interface ErrorSummaryProps {
  form: FeatureFlagForm
  /** The editor moves focus here after a failed submit. */
  ref: Ref<HTMLDivElement>
}

/**
 * Lists every problem after a submit attempt: where it is, what is wrong and
 * how to fix it. Each entry jumps to the control that needs attention.
 */
export function ErrorSummary({ form, ref }: ErrorSummaryProps) {
  const issues = useStore(
    form.store,
    (state) =>
      state.submissionAttempts > 0
        ? collectIssues(state.errorMap.onChange)
        : NO_ISSUES,
    sameIssues,
  )
  if (issues.length === 0) return null

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 outline-none focus-visible:ring-3 focus-visible:ring-destructive/30"
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold text-destructive">
        <CircleAlert aria-hidden="true" className="size-4" />
        {issues.length === 1
          ? 'Fix 1 problem before this flag can be used'
          : `Fix ${issues.length} problems before this flag can be used`}
      </h3>
      <ul className="mt-3 space-y-1.5 text-sm">
        {issues.map((issue) => (
          <li key={`${issue.name}:${issue.message}`}>
            <button
              type="button"
              onClick={() => focusField(issue.name)}
              className="rounded-sm text-left font-medium underline underline-offset-4 outline-none hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {issue.label}
            </button>
            <span className="text-muted-foreground"> — {issue.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
