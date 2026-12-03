import type { ReactNode } from 'react'

import { Label } from '#/components/ui/label'
import { cn } from '#/lib/utils'

import { useFieldFeedback } from '../field-feedback'

/** Accessibility wiring every control receives from its shell. */
interface ControlProps {
  id: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
}

interface FieldFrameProps {
  label: string
  /** Keeps the label for screen readers only, for compact rows. */
  hideLabel?: boolean
  description?: string
  className?: string
}

/**
 * Label, control and message of one control. A problem takes the place of
 * the description. Every field goes through it, so labelling, spacing and
 * error presentation are the same everywhere.
 */
export function FieldFrame({
  id,
  label,
  hideLabel = false,
  description,
  message,
  className,
  children,
}: FieldFrameProps & {
  id: string
  message: string | undefined
  children: (control: ControlProps) => ReactNode
}) {
  const note = message || description
  const noteId = `${id}-message`

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </Label>
      {children({
        id,
        'aria-invalid': message ? true : undefined,
        'aria-describedby': note ? noteId : undefined,
      })}
      {note ? (
        <p
          id={noteId}
          className={cn(
            'text-xs',
            message ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}

export interface FieldShellProps extends FieldFrameProps {
  /**
   * `always` shows a problem even on a field the user has not visited. For
   * problems that are the direct result of something the user just did
   * elsewhere, e.g. removing the variation this field refers to.
   */
  showMessage?: 'when-visited' | 'always'
}

/** The frame of a field component, fed with the field's own feedback. */
export function FieldShell({
  showMessage = 'when-visited',
  ...frame
}: FieldShellProps & { children: (control: ControlProps) => ReactNode }) {
  const feedback = useFieldFeedback(showMessage === 'always')
  return <FieldFrame {...frame} {...feedback} />
}

/**
 * Focus indicator of the controls this editor draws itself (toggles, tabs,
 * drag handles, focus targets). The ring uses the text color, so it keeps at
 * least 3:1 against every surface of both themes; the template's half
 * transparent ring does not.
 */
export const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-foreground/70'
