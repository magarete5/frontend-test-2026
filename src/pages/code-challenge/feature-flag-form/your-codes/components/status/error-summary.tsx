import type { Ref } from 'react'
import { useStore } from '@tanstack/react-form'
import { CircleAlert } from 'lucide-react'

import { cn } from '#/lib/utils'

import { FOCUS_RING } from '../../form/fields/focus-ring'
import { collectIssues, sameIssues } from '../../form/form-issues'
import type { FormIssue } from '../../form/form-issues'
import { useCheckedNames } from '../../form/revealed-fields'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'

const NO_ISSUES: FormIssue[] = []

interface ErrorSummaryProps {
  form: FeatureFlagForm
  /** The editor moves focus here after a failed submit. */
  ref: Ref<HTMLElement>
  /** Takes the user to the control that needs attention. */
  onSelect: (issue: FormIssue) => void
}

/**
 * Lists the problems the last check found and that are still open: where
 * each one is, what is wrong and how to fix it. Each entry jumps to the
 * control that needs attention, also when that control belongs to a flag that
 * is not open. Problems that appear later (a row added after the check) are
 * counted by the badge and listed by the next check.
 */
export function ErrorSummary({ form, ref, onSelect }: ErrorSummaryProps) {
  const checked = useCheckedNames(form)
  const issues = useStore(
    form.store,
    (state) =>
      checked.size > 0
        ? collectIssues(state.errorMap.onChange, checked)
        : NO_ISSUES,
    sameIssues,
  )
  // Flag names never contain a line break, so the joined string is a safe,
  // value-comparable snapshot of all of them. They are only needed while
  // there is something to list.
  const hasIssues = issues.length > 0
  const flagNamesKey = useStore(form.store, (state) =>
    hasIssues
      ? state.values.flags.map((flag) => flag.name.trim()).join('\n')
      : '',
  )
  if (issues.length === 0) return null

  const flagNames = flagNamesKey.split('\n')
  const describe = (issue: FormIssue) => {
    if (flagNames.length < 2) return issue.label
    const flagName = flagNames.at(issue.flagIndex)
    return `${flagName || `Flag ${issue.flagIndex + 1}`} › ${issue.label}`
  }

  return (
    // Focus is moved here after a failed check, which is what makes screen
    // readers announce it. A live region on top of that would read the list
    // twice, and again after every fix.
    <section
      ref={ref}
      tabIndex={-1}
      aria-label="Problems to fix"
      className={cn(
        'rounded-xl border border-destructive/40 bg-destructive/5 p-4',
        FOCUS_RING,
      )}
    >
      {/* The icon carries the red: red text on the tinted panel is too faint. */}
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <CircleAlert
          aria-hidden="true"
          className="size-4 shrink-0 text-destructive"
        />
        {issues.length === 1
          ? 'Fix 1 problem before the flag file can be used'
          : `Fix ${issues.length} problems before the flag file can be used`}
      </h2>
      <ul className="mt-3 space-y-1.5 text-sm">
        {issues.map((issue) => (
          <li key={`${issue.name}:${issue.message}`}>
            <button
              type="button"
              onClick={() => onSelect(issue)}
              className={cn(
                'rounded-sm text-left font-medium underline underline-offset-4 hover:text-destructive',
                FOCUS_RING,
              )}
            >
              {describe(issue)}
            </button>
            <span className="text-foreground/80"> — {issue.message}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
