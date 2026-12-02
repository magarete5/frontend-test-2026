import { cn } from '#/lib/utils'

/**
 * Column widths of a name/value row. The headings and the rows share it, so
 * they cannot drift apart.
 */
export const TWO_COLUMN_GRID = '@lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'

interface ColumnHeadersProps {
  first: string
  second: string
  /** Leaves room for the color dot that leads each variation row. */
  indent?: boolean
}

/**
 * Visible headings for a list of two-column rows (name and value). The rows'
 * inputs carry their own labels for assistive technology; these headings are
 * for sighted users, who would otherwise lose track of which column is which
 * once the placeholders are replaced by typed text.
 *
 */
export function ColumnHeaders({
  first,
  second,
  indent = false,
}: ColumnHeadersProps) {
  return (
    <div
      aria-hidden="true"
      // The right padding matches the remove button that ends each row.
      className={cn(
        'hidden gap-2 pr-10 text-xs font-medium text-muted-foreground @lg:grid',
        TWO_COLUMN_GRID,
        indent && 'pl-5',
      )}
    >
      <span>{first}</span>
      <span>{second}</span>
    </div>
  )
}
