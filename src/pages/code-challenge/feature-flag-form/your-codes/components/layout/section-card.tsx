import type { ReactNode } from 'react'

interface SectionCardProps {
  title: string
  description?: string
  /** Optional control shown at the right of the header. */
  action?: ReactNode
  children: ReactNode
}

/** The card every editor section sits in. */
export function SectionCard({
  title,
  description,
  action,
  children,
}: SectionCardProps) {
  return (
    <section className="rounded-xl border border-border bg-card text-card-foreground shadow-xs">
      <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="space-y-1.5">
          <h3 className="text-base leading-none font-semibold">{title}</h3>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  )
}
