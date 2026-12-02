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

export interface FieldShellProps {
  label: string
  /** Keeps the label for screen readers only, for compact rows. */
  hideLabel?: boolean
  description?: string
  className?: string
  /**
   * `always` shows a problem even on a field the user has not visited. For
   * problems that are the direct result of something the user just did
   * elsewhere, e.g. removing the variation this field refers to.
   */
  showMessage?: 'when-visited' | 'always'
}

/**
 * Label, control and message for one field. All field components share it,
 * so labelling, spacing and error presentation stay identical everywhere.
 */
export function FieldShell({
  label,
  hideLabel = false,
  description,
  className,
  showMessage = 'when-visited',
  children,
}: FieldShellProps & { children: (control: ControlProps) => ReactNode }) {
  const { id, message } = useFieldFeedback(showMessage === 'always')
  const messageId = `${id}-message`
  const hasMessage = Boolean(message ?? description)

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </Label>
      {children({
        id,
        'aria-invalid': message ? true : undefined,
        'aria-describedby': hasMessage ? messageId : undefined,
      })}
      {message ? (
        <p id={messageId} className="text-xs text-destructive">
          {message}
        </p>
      ) : description ? (
        <p id={messageId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  )
}
