import type { ReactNode } from 'react'

interface SectionCardProps {
  title: string
  description?: string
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
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </header>
      <div className="space-y-4 p-4 @md:p-5">{children}</div>
    </section>
  )
}
