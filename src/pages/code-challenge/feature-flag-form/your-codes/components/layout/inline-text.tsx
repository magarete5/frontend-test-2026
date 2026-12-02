import { cn } from '#/lib/utils'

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
