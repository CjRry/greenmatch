import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'

/** Question-and-answer rows between hairlines. Native <details>, so keyboard and find-in-page work. */
export function Accordion({ items }: { items: readonly { q: string; a: ReactNode }[] }) {
  return (
    <div className="border-t border-line-strong">
      {items.map((it) => (
        <details key={it.q} className="group border-b border-line-strong">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-bold text-ink hover:text-brand-strong [&::-webkit-details-marker]:hidden">
            {it.q}
            <Plus className="size-5 shrink-0 text-brand-strong transition-transform duration-200 group-open:rotate-45" aria-hidden />
          </summary>
          <div className="max-w-2xl pb-6 text-ink-soft">{it.a}</div>
        </details>
      ))}
    </div>
  )
}
