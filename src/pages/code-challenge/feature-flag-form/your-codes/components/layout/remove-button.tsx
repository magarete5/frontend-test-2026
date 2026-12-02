import type { MouseEvent } from 'react'
import { Trash2 } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

interface RemoveButtonProps {
  /** Accessible name; says what is removed, e.g. "Remove variation 2". */
  label: string
  /** Tooltip, when it should differ from the label. */
  title?: string
  /** Why the item cannot be removed. Disables the button when set. */
  disabledReason?: string
  size?: 'icon' | 'icon-sm'
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}

/**
 * The trash button that ends a row. It stays as quiet as a drag handle until
 * it is pointed at, so a column of them does not compete with the inputs.
 */
export function RemoveButton({
  label,
  title = label,
  disabledReason,
  size = 'icon',
  onClick,
}: RemoveButtonProps) {
  const disabled = disabledReason !== undefined

  return (
    // A disabled button ignores the pointer, so its own tooltip would never
    // show. The wrapper carries the reason instead.
    <span
      title={disabled ? disabledReason : undefined}
      className={cn('inline-flex shrink-0', disabled && 'cursor-not-allowed')}
    >
      <Button
        type="button"
        variant="ghost"
        size={size}
        disabled={disabled}
        aria-label={label}
        title={disabled ? undefined : title}
        data-remove=""
        onClick={onClick}
        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </span>
  )
}
