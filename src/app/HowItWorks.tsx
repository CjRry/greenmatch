import { useEffect, useRef, useState } from 'react'
import { ETA_NOTE, STAGES } from '../core/constants/stages'
import { paths } from '../core/paths'
import type { StageKey } from '../core/types'
import { useSession } from '../core/session'
import { ButtonLink, EquipmentScene, PageHeader, Scene, StepScene, cx } from '../ui'

const PICTURE: Record<StageKey, React.ReactNode> = {
  register: <Scene kind="estate" light="dawn" />,
  assess: <EquipmentScene equip="ems" />,
  survey: <StepScene step="survey" />,
  quote: <EquipmentScene equip="motor_vfd" />,
  contract: <StepScene step="contract" />,
  construction: <StepScene step="construction" />,
  acceptance: <EquipmentScene equip="carbon_consulting" />,
  compare: <Scene kind="solar" light="day" />,
}

const CHANGES = [
  { title: '說出困擾就好', body: '用平常說話的方式寫下設備和問題，AI 整理成標準需求表，你確認後才送出。', picture: <EquipmentScene equip="boiler" /> },
  { title: '只比較 2 家', body: '平台推薦 2 家合適的廠商並附上理由，不用等十幾家輪流來電報價。', picture: <Scene kind="estate" light="day" /> },
  { title: '每一步都看得到', body: '案件像包裹一樣一站一站往前，輪到誰處理、要準備什麼，雙方看到的都一樣。', picture: <Scene kind="grid" light="dusk" /> },
]

/** 節能改善流程: what the platform changes, then the 8 stages as a scroll-through. */
export default function HowItWorks() {
  const { role } = useSession()
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLLIElement | null)[]>([])

  // The current stage is the last one whose top has passed 60% of the screen, so jumping or flicking can't skip it.
  useEffect(() => {
    const update = () => {
      const line = window.innerHeight * 0.6
      setActive(Math.max(0, steps.current.findLastIndex((el) => el !== null && el.getBoundingClientRect().top < line)))
    }
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const goTo = (i: number) => steps.current[i]?.scrollIntoView({ block: 'center' })

  return (
    <div className="flex flex-col">
      <PageHeader title="節能改善，從說出困擾開始" description="8 個標準階段，從登記需求一路走到用電真的下降。" breadcrumbs={[{ label: '首頁', to: paths.home() }, { label: '節能改善流程' }]} />

      <section aria-label="工廠會感受到的不同" className="grid py-10 sm:py-16 md:grid-cols-3">
        {CHANGES.map((c, i) => (
          <div key={c.title} className={cx('flex flex-col', i === 1 && 'md:flex-col-reverse')}>
            <div className="aspect-[4/3] overflow-hidden">{c.picture}</div>
            <div className="flex flex-col items-center gap-4 px-6 py-10 text-center md:aspect-[4/3] md:justify-center md:py-4">
              <h2 className="font-display text-2xl font-bold text-ink">{c.title}</h2>
              <span className="h-1 w-12 bg-brand" aria-hidden />
              <p className="text-ink-soft">{c.body}</p>
            </div>
          </div>
        ))}
      </section>

      <section aria-label="八個階段" className="bleed on-dark bg-night lg:grid lg:grid-cols-[45fr_55fr]">
        <div className="sticky z-10 top-16 z-10 h-52 overflow-hidden sm:h-72 lg:h-[calc(100dvh-4rem)]">
          {STAGES.map((s, i) => (
            <div key={s.key} className={cx('absolute inset-0 transition-opacity duration-500', i === active ? 'opacity-100' : 'opacity-0')} aria-hidden>
              {PICTURE[s.key]}
            </div>
          ))}
        </div>
        <div className="relative">
          <ol className="gutter mx-auto max-w-2xl py-16 lg:mr-28 lg:py-[30vh]">
            {STAGES.map((s, i) => (
              <li
                key={s.key}
                data-step={i}
                ref={(el) => {
                  steps.current[i] = el
                }}
                className={cx('flex flex-col gap-3 py-12 transition-opacity duration-300 lg:py-24', i === active ? 'opacity-100' : 'opacity-55')}
              >
                <p className="font-bold">
                  第 {s.n} 階段・{s.ownerLabel}負責・{s.eta}
                </p>
                <h2 className="font-display text-3xl font-bold sm:text-4xl">{s.label}</h2>
                <p className="text-lg">{s.what}</p>
                <p className="border-l-4 border-brand pl-4 text-ink-soft">{role === 'vendor' ? `廠商要做：${s.vendorTodo}` : `工廠準備：${s.factoryPrep}`}</p>
              </li>
            ))}
          </ol>
          <nav aria-label="跳到階段" className="absolute inset-y-0 right-8 hidden border-l border-line lg:block">
            <div className="sticky top-1/4 flex flex-col">
              {STAGES.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  aria-label={`第 ${s.n} 階段 ${s.label}`}
                  aria-current={i === active ? 'step' : undefined}
                  onClick={() => goTo(i)}
                  className={cx('tabular -ml-px h-14 border-l-4 px-5 text-left font-bold', i === active ? 'border-on-night' : 'border-transparent opacity-70 hover:opacity-100')}
                >
                  0{s.n}
                </button>
              ))}
            </div>
          </nav>
        </div>
      </section>

      <section className="flex flex-col items-center gap-6 py-16 text-center sm:py-24">
        <h2 className="max-w-2xl font-display text-3xl font-bold text-ink sm:text-4xl">{role === 'vendor' ? '看看哪些工廠正在找你' : '第一階段大約 10 分鐘'}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {role === 'vendor' ? (
            <ButtonLink to={paths.needs()} size="lg">
              逛需求市集
            </ButtonLink>
          ) : (
            <>
              <ButtonLink to={role === 'factory' ? paths.newNeed() : `${paths.register('factory')}&mode=quick`} size="lg">
                登記節能需求
              </ButtonLink>
              <ButtonLink to={paths.billCheckup()} variant="secondary" size="lg">
                先檢查電費單
              </ButtonLink>
            </>
          )}
        </div>
        <p className="text-sm text-muted">{ETA_NOTE}</p>
      </section>
    </div>
  )
}
