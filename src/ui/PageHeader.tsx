import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Scene, type SceneKind, type SceneLight } from './Scene'
import { cx } from './cx'

export interface BreadcrumbItem {
  label: string
  to?: string
}

interface PageLook {
  kind: SceneKind
  light: SceneLight
  /** Reading pages open with a tall picture; working pages keep it short so the tool stays in view. */
  tall?: boolean
  eyebrow?: string
}

/** Which picture a page opens with. First match wins. */
const LOOKS: [RegExp, PageLook][] = [
  [/^\/vendors/, { kind: 'estate', light: 'day', tall: true, eyebrow: '找廠商' }],
  [/^\/regions/, { kind: 'coast', light: 'day', tall: true, eyebrow: '找廠商' }],
  [/^\/library/, { kind: 'solar', light: 'day', tall: true, eyebrow: '案例與成效' }],
  [/^\/public-cases/, { kind: 'solar', light: 'dusk', tall: true, eyebrow: '案例與成效' }],
  [/^\/how-it-works/, { kind: 'valley', light: 'dawn', tall: true, eyebrow: '節能改善' }],
  [/^\/about/, { kind: 'coast', light: 'dawn', tall: true }],
  [/^\/methodology/, { kind: 'grid', light: 'dusk', tall: true, eyebrow: '關於綠媒' }],
  [/^\/faq/, { kind: 'forest', light: 'dusk', tall: true, eyebrow: '關於綠媒' }],
  [/^\/needs/, { kind: 'valley', light: 'day', tall: true, eyebrow: '找案源' }],
  [/^\/bill-checkup/, { kind: 'grid', light: 'day' }],
  [/^\/carbon/, { kind: 'forest', light: 'day' }],
  [/^\/cases/, { kind: 'estate', light: 'dusk' }],
  [/^\/feedback/, { kind: 'coast', light: 'dusk' }],
  [/^\/(new-need|register)/, { kind: 'estate', light: 'dawn' }],
]
const DEFAULT_LOOK: PageLook = { kind: 'valley', light: 'day' }

/** The trail back to the parent pages. PageHeader shows it; pages with their own cover place it themselves. */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="麵包屑" className="flex min-w-0 flex-wrap items-center gap-1 text-sm text-muted">
      {items.map((item, idx) => (
        <span key={`${item.label}-${idx}`} className="inline-flex min-w-0 items-center gap-1">
          {idx > 0 ? <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden /> : null}
          {item.to && idx < items.length - 1 ? (
            <Link to={item.to} className="truncate font-bold text-brand-strong hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="truncate text-ink-soft" aria-current={idx === items.length - 1 ? 'page' : undefined}>
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  )
}

/** Top of every page: a full-width scene with the title on it, then a slim bar for the trail and actions. */
export function PageHeader({
  title,
  description,
  back,
  breadcrumbs,
  actions,
  eyebrow,
}: {
  title: ReactNode
  description?: ReactNode
  back?: { to: string; label: string }
  breadcrumbs?: BreadcrumbItem[]
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  const { pathname } = useLocation()
  const look = LOOKS.find(([re]) => re.test(pathname))?.[1] ?? DEFAULT_LOOK
  const top = eyebrow ?? look.eyebrow
  const hasTrail = Boolean(breadcrumbs?.length || back)
  return (
    <header className="page-head flex flex-col pb-6">
      <div className="bleed relative isolate overflow-hidden bg-night print:bg-transparent">
        <div className="absolute inset-0 -z-10 print:hidden">
          <Scene kind={look.kind} light={look.light} />
          <div className="absolute inset-0 bg-scrim" />
        </div>
        <div className={cx('on-dark gutter mx-auto flex max-w-4xl flex-col items-center justify-center gap-4 text-center', look.tall ? 'min-h-72 py-14 sm:min-h-96 print:min-h-0 print:py-4' : 'min-h-48 py-10 sm:min-h-60 print:min-h-0 print:py-4')}>
          {top ? <div className="text-base font-bold">{top}</div> : null}
          <h1 className={cx('font-display font-bold text-ink [&_span]:justify-center', look.tall ? 'text-3xl sm:text-5xl' : 'text-3xl sm:text-4xl')}>{title}</h1>
          {description ? <p className="max-w-2xl text-balance text-ink-soft sm:text-lg [&_a]:underline">{description}</p> : null}
        </div>
      </div>
      {hasTrail || actions ? (
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line-strong py-3">
          {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
          {back ? (
            <Link to={back.to} className="inline-flex w-fit items-center gap-0.5 text-sm font-bold text-brand-strong hover:underline">
              <ChevronLeft className="size-4" aria-hidden />
              {back.label}
            </Link>
          ) : null}
          {actions ? <div className="ml-auto flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      ) : null}
    </header>
  )
}
