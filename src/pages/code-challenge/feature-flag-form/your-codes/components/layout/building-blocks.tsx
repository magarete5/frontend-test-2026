import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

/*
 * The small pieces every section of the editor is built from: the card a
 * section sits in, the headings of a two-column list, the add and remove
 * buttons of a list, the words between the controls of a row and the dot
 * that identifies a variation.
 */

interface SectionCardProps {
  title: string
  description: string
  children: ReactNode
}

/** The card every editor section sits in. */
export function SectionCard({
  title,
  description,
  children,
}: SectionCardProps) {
  return (
    <section className="rounded-xl border border-border bg-card text-card-foreground shadow-xs">
      {/* No rule under the header: rules, groups and conditions already draw
          their own frames, and spacing is enough to set the title apart. */}
      <header className="space-y-1.5 px-4 pt-4 @md:px-5 @md:pt-5">
        <h2 className="text-base leading-none font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <div className="space-y-4 p-4 @md:p-5">{children}</div>
    </section>
  )
}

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

interface InlineTextProps {
  children: string
  className?: string
}

/** A word between two controls of a row, level with the text inside them. */
export function InlineText({ children, className }: InlineTextProps) {
  return (
    <span className={cn('mt-1.5 text-sm text-muted-foreground', className)}>
      {children}
    </span>
  )
}

/** Dot colors that identify variations, cycled by position. */
const VARIATION_COLORS = [
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-teal-500',
] as const

/**
 * The colored dot in front of a variation. The same variation gets the same
 * color wherever it is listed, which ties the rollout rows to the variations.
 */
export function VariationDot({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-2.5 size-3 shrink-0 rounded-full',
        VARIATION_COLORS[index % VARIATION_COLORS.length],
      )}
    />
  )
}
