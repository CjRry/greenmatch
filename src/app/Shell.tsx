import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { ArrowUp, Compass } from 'lucide-react'
import { useEffect, useState } from 'react'
import { paths } from '../core/paths'
import { useSession } from '../core/session'
import { useCollection } from '../core/store/StoreProvider'
import type { Role } from '../core/types'
import { cx, useToast } from '../ui'
import { SiteFooter } from './SiteFooter'
import { AnnouncementBar, SiteHeader } from './SiteHeader'

/** Reading pages: the walkthrough bar would only get in the way. */
const NO_GUIDE = /^\/($|about|methodology|faq|how-it-works|regions|library|public-cases|vendors$)/

interface GuideStep {
  to: string
  label: string
  /** Set only on a step whose label says it switches company: sign in as this company first. */
  switchTo?: { id: string; name: string }
}

const ACCEPTANCE_STAGES = new Set(['acceptance', 'compare'])

function TrialGuideBar({ role, isDemo }: { role: Role | null; isDemo: boolean }) {
  const { companyId, signInAs } = useSession()
  const cases = useCollection('cases')
  const quotes = useCollection('quotes')
  const companies = useCollection('companies')
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const factoryCases = (cases ?? [])
    .filter((c) => c.factoryId === companyId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const ownFactoryCaseId = factoryCases[0]?.id
  // Step ③ shows quotes, so it goes to the newest case that has any (OBS-0004 §2-6: the newest demo
  // case c12 has none). Falls back to the demo case c01.
  const quotedCaseIds = new Set((quotes ?? []).map((q) => q.caseId))
  const ownQuotedCaseId = factoryCases.find((c) => quotedCaseIds.has(c.id))?.id
  // Step ⑤ shows acceptance and the before/after saving: this factory's own case there, else (demo
  // accounts only) the demo case waiting for acceptance, behind a button that says it switches.
  const ownAcceptCaseId = factoryCases.find((c) => ACCEPTANCE_STAGES.has(c.stage))?.id
  const demoAcceptCase = (cases ?? []).find((c) => c.stage === 'acceptance' && c.status === 'active')
  const demoAcceptFactory = demoAcceptCase ? (companies ?? []).find((c) => c.id === demoAcceptCase.factoryId && c.isDemo) : undefined

  const vendorCases = (cases ?? [])
    .filter((c) => c.shortlist.includes(companyId ?? '') || c.selectedVendorId === companyId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const ownVendorCaseId = vendorCases[0]?.id

  // The home page is the marketplace only; the walkthrough lives in 案例儲存庫 → 如何使用 / 示範體驗.
  if (NO_GUIDE.test(location.pathname)) return null
  if (!role && location.pathname === '/bill-checkup') return null
  if (role && !isDemo && ((role === 'factory' && factoryCases.length > 0) || (role === 'vendor' && vendorCases.length > 0))) {
    return null
  }

  const quickTry = (targetCompanyId: string, targetPath: string) => {
    signInAs(targetCompanyId)
    navigate(targetPath)
  }

  // Steps open this company's own records, or the workspace when it has none yet (the workspace says
  // how to start). Only step ⑤ may switch company, and its label says so.
  const factoryCaseId = ownQuotedCaseId ?? ownFactoryCaseId
  const acceptStep: GuideStep = ownAcceptCaseId
    ? { to: paths.case(ownAcceptCaseId), label: '⑤ 驗收與節電成效' }
    : isDemo && demoAcceptCase && demoAcceptFactory
      ? {
          to: paths.case(demoAcceptCase.id),
          label: `⑤ 驗收示範（切換為${demoAcceptFactory.name.replace(/(股份)?有限公司$/, '')}）`,
          switchTo: { id: demoAcceptFactory.id, name: demoAcceptFactory.name },
        }
      : { to: paths.me(), label: '⑤ 驗收與節電成效' }
  const factorySteps: GuideStep[] = [
    { to: paths.newNeed(), label: '① 口語登記需求' },
    { to: ownFactoryCaseId ? paths.caseMatch(ownFactoryCaseId) : paths.me(), label: '② 推薦與補助試算' },
    { to: factoryCaseId ? paths.caseQuotes(factoryCaseId) : paths.me(), label: '③ 報價比價與回本' },
    { to: ownFactoryCaseId ? paths.case(ownFactoryCaseId) : paths.me(), label: '④ 8 階段追蹤' },
    acceptStep,
  ]

  const vendorSteps: GuideStep[] = [
    { to: paths.needs(), label: '① 需求市集找案源' },
    { to: paths.need('n14'), label: '② 標準需求表規格' },
    { to: ownVendorCaseId ? paths.case(ownVendorCaseId) : paths.me(), label: '③ 受邀案件工作台' },
    { to: paths.vendor(companyId ?? 'v01'), label: '④ 實績與補助標章' },
  ]

  const renderSteps = (steps: GuideStep[]) =>
    steps.map((s) => {
      const active = location.pathname === s.to
      const cls = cx(
        'rounded-sm border px-2.5 py-1 transition-colors',
        active
          ? 'border-brand-strong bg-brand-strong font-bold text-on-brand'
          : 'border-line-strong bg-surface text-ink-soft hover:border-brand hover:text-ink',
      )
      if (s.switchTo) {
        const target = s.switchTo
        return (
          <button
            key={s.label}
            type="button"
            className={cls}
            onClick={() => {
              quickTry(target.id, s.to)
              toast({ title: `已切換為${target.name}`, body: '可從右上角切回原本的身分', tone: 'success' })
            }}
          >
            {s.label}
          </button>
        )
      }
      return (
        <Link key={s.label} to={s.to} className={cls}>
          {s.label}
        </Link>
      )
    })

  return (
    <div className="border-b border-line bg-sunken" role="region" aria-label="3 分鐘試用導覽">
      <div className="gutter mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
        {role === 'factory' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-bold text-brand-strong">
              <Compass className="size-4" aria-hidden />
              工廠 3 分鐘體驗：
            </span>
            {renderSteps(factorySteps)}
          </div>
        ) : role === 'vendor' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-bold text-brand-strong">
              <Compass className="size-4" aria-hidden />
              廠商 3 分鐘體驗：
            </span>
            {renderSteps(vendorSteps)}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-bold text-brand-strong">
              <Compass className="size-4" aria-hidden />
              免註冊一鍵體驗：
            </span>
            <button
              type="button"
              onClick={() => quickTry('f01', paths.caseMatch('c01'))}
              className="rounded-sm border border-line-strong bg-surface px-2.5 py-1 font-medium text-ink hover:border-brand"
            >
              切換工廠視角（永豐金屬）
            </button>
            <button
              type="button"
              onClick={() => quickTry('v01', paths.needs())}
              className="rounded-sm border border-line-strong bg-surface px-2.5 py-1 font-medium text-ink hover:border-brand"
            >
              切換廠商視角（綠能節電）
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function BackToTop() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 1400)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  if (!show) return null
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0 })}
      className="fixed right-4 bottom-4 z-30 inline-flex h-12 items-center gap-2 bg-navy px-5 text-sm font-bold text-on-navy hover:bg-navy-strong print:hidden"
    >
      <ArrowUp className="size-4" aria-hidden />
      回到頂端
    </button>
  )
}

export function Shell() {
  const { role, company } = useSession()
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <AnnouncementBar />
      <SiteHeader />
      <div className="print:hidden">
        <TrialGuideBar role={role} isDemo={company?.isDemo ?? false} />
      </div>
      <main className="gutter mx-auto w-full max-w-[1200px] flex-1 pt-10 pb-20 print:py-0">
        <Outlet />
      </main>
      <SiteFooter />
      <BackToTop />
      <ScrollRestoration />
    </div>
  )
}
