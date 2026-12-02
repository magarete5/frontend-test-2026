import type { ComponentProps } from 'react'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'

/**
 * The "+ Add ..." button under or above a list. Pass `data-add` on the one
 * that focus should fall back to when the list's last row is removed.
 */
export function AddButton({
  children,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button type="button" variant="outline" size="sm" {...props}>
      <Plus aria-hidden="true" />
      {children}
    </Button>
  )
}
