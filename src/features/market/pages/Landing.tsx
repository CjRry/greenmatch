import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CalendarClock, ChevronLeft, ChevronRight, Cog, FileCheck2, Leaf, PiggyBank, Search, SearchX, Store, X, Zap } from 'lucide-react'
import { SPECIALTY_LABEL } from '../../../core/constants/equipment'
import { CITIES } from '../../../core/constants/geo'
import { formatNtd, formatNumber } from '../../../core/format'
import { paths } from '../../../core/paths'
import { useSession } from '../../../core/session'
import { useSearchLog } from '../../../core/searchLog'
import { useCollection } from '../../../core/store/StoreProvider'
import type { Company, Specialty } from '../../../core/types'
import { PUBLIC_CASES } from '../../../data/publicCases'
import { INDUSTRY_EMISSION_FACTOR } from '../../../data/taipowerTariffs'
import {
  Button,
  ButtonLink,
  Card,
  CompanyAvatar,
  DemoBadge,
  EmptyState,
  EquipmentScene,
  FilterChips,
  InstallCard,
  RatingStars,
  Scene,
  Skeleton,
  StepScene,
  Tabs,
  VendorCollectionCard,
  collectionEquip,
  photoPicks,
  cx,
} from '../../../ui'
import { VendorHome } from '../components/VendorHome'
import { buildCollections, filterCollections, type CollectionSort, type VendorCollection } from '../lib/collections'

const SORT_TABS: { key: CollectionSort; label: string }[] = [
  { key: 'installs', label: '安裝最多' },
  { key: 'saving', label: '節電最高' },
  { key: 'rating', label: '評價最高' },
]

function isSort(v: string | null): v is CollectionSort {
  return v === 'installs' || v === 'saving' || v === 'rating'
}

/**
 * Home. A signed-in vendor gets their own workspace (their work, needs that fit, their collection);
 * everyone else gets the vendor market.
 */
export default function Landing() {
  const { company } = useSession()
  return company?.role === 'vendor' ? <VendorHome vendor={company} /> : <MarketHome />
}

/**
 * The market as an editorial home page: a full-width picture with the search on it, then what the platform does,
 * a featured vendor, published results, ranking, stories and every collection. A search or category
 * collapses all of it to the results. Filters live in the URL so Back and shared links keep them.
 * The walkthroughs and samples live in 案例儲存庫.
 */
function MarketHome() {
  const companies = useCollection('companies')
  const reviews = useCollection('reviews')
  const cases = useCollection('cases')
  const { company } = useSession()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const specialty = (params.get('cat') ?? '') as Specialty | ''
  const sortParam = params.get('sort')
  const sort: CollectionSort = isSort(sortParam) ? sortParam : 'installs'
  const [draft, setDraft] = useState(q)
  // Keep the box in step with the URL (Back, a shared link, 清除篩選).
  useEffect(() => setDraft(q), [q])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const all = useMemo(() => (companies && reviews ? buildCollections(companies, reviews, sort) : undefined), [companies, reviews, sort])
  const byText = useMemo(() => (all ? filterCollections(all, '', q) : undefined), [all, q])
  const shown = useMemo(() => (byText ? filterCollections(byText, specialty) : undefined), [byText, specialty])
  useSearchLog({ source: 'home', query: q, filters: { specialty, sort: sort === 'installs' ? '' : sort }, resultCount: shown?.length ?? 0 })
  const categories = useMemo(() => {
    const count = new Map<Specialty, number>()
    for (const c of byText ?? []) for (const s of c.vendor.vendor.specialties) count.set(s, (count.get(s) ?? 0) + 1)
    return [...count.entries()].sort((a, b) => b[1] - a[1])
  }, [byText])
  // The home page shows the newest case of each machine the sections above it don't already picture.
  const others = useMemo(() => {
    const newest = new Map<Specialty, InstallItem>()
    for (const c of all ?? [])
      for (const install of c.installs) {
        const had = newest.get(install.equip)?.install
        if (!had || install.year * 100 + install.month > had.year * 100 + had.month) newest.set(install.equip, { install, collection: c })
      }
    const told = new Set<Specialty | undefined>(STORY_IDS.map((id) => PUBLIC_CASES.find((c) => c.id === id)?.equip))
    told.add(all?.[0]?.stats.topEquips[0])
    return [...newest.values()]
      .filter((x) => !told.has(x.install.equip))
      .sort((a, b) => b.install.year * 100 + b.install.month - (a.install.year * 100 + a.install.month))
      .slice(0, 4)
  }, [all])
  const latest = useMemo(
    () =>
      (shown ?? [])
        .flatMap((c) => c.installs.filter((i) => !specialty || i.equip === specialty).map((i) => ({ install: i, collection: c })))
        .sort((a, b) => b.install.year * 100 + b.install.month - (a.install.year * 100 + a.install.month))
        .slice(0, 8),
    [shown, specialty],
  )

  const cities = useMemo(() => {
    const served = new Set((all ?? []).flatMap((c) => c.vendor.vendor.serviceCities))
    return CITIES.filter((c) => served.has(c))
  }, [all])

  const activeCases = useMemo(() => {
    if (!company || !cases) return 0
    return cases.filter(
      (c) =>
        c.status === 'active' &&
        (company.role === 'factory' ? c.factoryId === company.id : c.shortlist.includes(company.id) || c.selectedVendorId === company.id),
    ).length
  }, [company, cases])

  const loading = shown === undefined
  const filtering = Boolean(q || specialty)
  const clearFilters = () => {
    setDraft('')
    setParams({}, { replace: true })
  }
  const startNeed = company ? paths.newNeed() : `${paths.register('factory')}&mode=quick`

  const chips = categories.length ? (
    <FilterChips
      label="依設備類別篩選"
      items={[
        { key: '' as Specialty | '', label: '全部', count: byText?.length },
        ...categories.map(([s, n]) => ({ key: s as Specialty | '', label: SPECIALTY_LABEL[s], count: n })),
      ]}
      value={specialty}
      onChange={(k) => setParam('cat', k)}
    />
  ) : null
  // Stays in one place whether or not a filter is on, so the pressed chip keeps keyboard focus.

  return (
    <div className="page-head flex flex-col">
      <section
        aria-label="搜尋節能廠商"
        className={cx('bleed relative isolate flex items-center overflow-hidden bg-night', filtering ? 'min-h-72 py-10' : 'min-h-[32rem] py-16 lg:min-h-[40rem]')}
      >
        <div className="absolute inset-0 -z-10">
          <Scene kind="valley" />
          {/* Darkens only the side the words sit on, so the picture stays clear. */}
          <div className="absolute inset-0 bg-night/55 lg:bg-transparent lg:bg-linear-to-r lg:from-night/85 lg:via-night/50 lg:to-transparent" />
        </div>
        <div className="mx-auto w-full max-w-[1200px] px-4">
          <div className="max-w-2xl">
            <h1 className={cx('font-display font-bold text-on-night', filtering ? 'text-4xl' : 'text-5xl sm:text-6xl lg:text-7xl')}>找節能廠商</h1>
            <p className="mt-4 text-lg text-balance text-on-night sm:text-xl">說出設備的問題，平台推薦 2 家廠商並附上理由。</p>
            <form
              role="search"
              className="mt-8 flex items-center gap-2 rounded-md bg-on-night p-2 shadow-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-on-night"
              onSubmit={(e) => {
                e.preventDefault()
                setParam('q', draft.trim())
              }}
            >
              <label htmlFor="home-search" className="sr-only">
                搜尋廠商、設備或產業
              </label>
              <Search className="ml-3 hidden size-5 shrink-0 text-night/60 sm:block" aria-hidden />
              <input
                id="home-search"
                type="search"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (!e.target.value) setParam('q', '')
                }}
                placeholder="空壓機、食品加工、台南"
                enterKeyHint="search"
                className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base text-night outline-none placeholder:text-night/60 sm:text-lg"
              />
              <Button type="submit" size="lg" aria-label="搜尋廠商" className="shrink-0">
                <span>
                  搜尋<span className="hidden sm:inline">廠商</span>
                </span>
              </Button>
            </form>
            <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-1">
              {[
                { to: paths.billCheckup(), label: '免費做電費單健檢' },
                { to: startNeed, label: '登記節能需求' },
              ].map((l) => (
                <Link key={l.label} to={l.to} className="inline-flex min-h-11 items-center gap-1 font-bold text-on-night underline-offset-4 hover:underline">
                  {l.label}
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {company ? (
        <div className="pt-8">
          <WorkspaceStrip company={company} activeCases={activeCases} />
        </div>
      ) : null}

      {chips ? <div className="border-b border-line py-6">{chips}</div> : null}

      {loading ? (
        <div className="flex flex-col gap-4 py-14" aria-busy="true" aria-label="載入中">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col gap-8 py-14">
          {filtering ? (
            <EmptyState
              icon={<SearchX className="size-6" aria-hidden />}
              title="找不到符合的廠商"
              body={`沒有廠商符合${q ? `「${q}」` : ''}${specialty ? `與「${SPECIALTY_LABEL[specialty]}」` : ''}。換個關鍵字，或清除篩選看全部廠商。`}
              action={
                <Button variant="secondary" onClick={clearFilters} icon={<X className="size-4" aria-hidden />}>
                  清除篩選
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Store className="size-6" aria-hidden />}
              title="名錄裡還沒有節能廠商"
              body="節能廠商登錄公司並填寫實績案例後，就會以系列的形式出現在這裡。"
              action={<ButtonLink to={paths.register('vendor')}>登錄節能廠商</ButtonLink>}
            />
          )}
        </div>
      ) : filtering ? (
        <div className="flex flex-col gap-8 py-12">
          <div className="flex flex-col gap-4">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-live="polite">
              <span className="font-display text-3xl font-bold text-ink">
                {q ? `「${q}」` : ''}
                {specialty ? SPECIALTY_LABEL[specialty] : ''}找到 {shown.length} 家廠商
              </span>
              <button type="button" onClick={clearFilters} className="inline-flex min-h-11 items-center gap-1 font-bold text-brand-strong hover:underline">
                <X className="size-4" aria-hidden />
                清除篩選
              </button>
            </p>
          </div>
          <AllCollections collections={shown} />
          <LatestInstalls items={latest} />
        </div>
      ) : (
        <>
          <Offerings needTo={startNeed} />

          <div className="pb-20 sm:pb-28">
            <FeaturedCarousel key={sort} collections={shown.slice(0, 4)} />
          </div>

          <PublicResults />

          <section className="flex flex-col gap-4 py-20 sm:py-28" aria-label="熱門節能廠商">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className={BIG_TITLE}>熱門節能廠商</h2>
              <Link to={paths.vendors()} className={TEXT_LINK}>
                看廠商名錄
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </div>
            <Tabs label="排序方式" items={SORT_TABS} value={sort} onChange={(k) => setParam('sort', k === 'installs' ? '' : k)} />
            <RankingTable collections={shown.slice(0, 10)} />
          </section>

          <PublicStories />

          <MoreInstalls items={others} />

          <section aria-label="完整案例" className="bleed relative isolate overflow-hidden">
            <div className="absolute inset-0 -z-10">
              <Scene kind="solar" light="dusk" />
              <div className="absolute inset-0 bg-scrim" />
            </div>
            <div className="on-dark gutter mx-auto flex min-h-[30rem] max-w-3xl flex-col items-center justify-center gap-6 py-20 text-center">
              <h2 className="font-display text-4xl font-bold sm:text-6xl">每一件案子，都看得到過程</h2>
              <p className="max-w-xl sm:text-lg">從場勘、報價到用電比對，看別家工廠怎麼一步步把電費降下來。</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link to={paths.library()} className="inline-flex h-14 items-center bg-on-night px-8 font-bold text-night hover:bg-brand-soft hover:text-night">
                  打開案例儲存庫
                </Link>
                <Link to={paths.library('howto')} className="inline-flex h-14 items-center border border-on-night px-8 font-bold hover:bg-on-night hover:text-night">
                  如何使用
                </Link>
              </div>
            </div>
          </section>

          <WaysToStart needTo={startNeed} showVendor={!company} />

          <CityFinder cities={cities} />
        </>
      )}
    </div>
  )
}

const TEXT_LINK = 'inline-flex min-h-11 items-center gap-1 font-bold text-brand-strong underline-offset-4 hover:underline'
const BIG_TITLE = 'font-display text-3xl font-bold text-ink sm:text-4xl'

/** Four things the platform does, as a headline beside a 2×2 of links. */
function Offerings({ needTo }: { needTo: string }) {
  const items = [
    { to: paths.billCheckup(), title: '檢查電費單', body: '填 5–6 個數字，看有沒有超約附加費和功因加收。' },
    { to: needTo, title: '整理需求', body: '用平常說話的方式描述，AI 幫你寫成標準需求表。' },
    { to: paths.howItWorks(), title: '追蹤進度', body: '每個案件走 8 個標準階段，輪到誰處理一看就知道。' },
    { to: paths.carbon(), title: '盤查碳排', body: '把用電和燃料換算成排放量，找出工廠的熱點。' },
  ]
  return (
    <section aria-label="平台能幫你做什麼" className="grid gap-10 py-20 sm:py-28 lg:grid-cols-[1fr_2fr] lg:gap-16">
      <div>
        <h2 className="font-display text-3xl leading-snug font-bold text-ink">省電這件事，不用先懂設備</h2>
        <p className="mt-4 text-ink-soft sm:text-lg">先看清楚錢花在哪，再決定要不要找廠商。</p>
      </div>
      <ul className="grid gap-x-10 sm:grid-cols-2">
        {items.map((it) => (
          <li key={it.title} className="border-t border-line-strong py-6 sm:[&:nth-child(-n+2)]:border-t-0 sm:[&:nth-child(-n+2)]:pt-0">
            <Link to={it.to} className="group block">
              <span className="flex items-center gap-1 text-xl font-bold text-brand-strong group-hover:underline">
                {it.title}
                <ChevronRight className="size-5" aria-hidden />
              </span>
              <span className="mt-2 block text-balance text-ink-soft">{it.body}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const sum = (list: readonly (number | null)[]) => list.reduce<number>((a, b) => a + (b ?? 0), 0)

/** Published results from 能源署, not the platform's own: the source sits with the numbers. */
function PublicResults() {
  const kwh = sum(PUBLIC_CASES.map((c) => c.savedKwhPerYear))
  const paybacks = PUBLIC_CASES.map((c) => c.reportedPaybackYears).filter((n): n is number => n != null)
  const stats = [
    { icon: FileCheck2, value: `${PUBLIC_CASES.length} 件`, label: '經濟部能源署公開的節能案例' },
    { icon: Zap, value: `${formatNumber(kwh / 10_000)} 萬度`, label: '合計每年省下的電' },
    { icon: PiggyBank, value: `${formatNumber(sum(PUBLIC_CASES.map((c) => c.savedNtdPerYear)) / 10_000)} 萬元`, label: '合計每年省下的電費' },
    { icon: Leaf, value: `${formatNumber((kwh * INDUSTRY_EMISSION_FACTOR.kgPerKwh) / 1000)} 噸`, label: `每年約減少的碳排，以每度 ${INDUSTRY_EMISSION_FACTOR.kgPerKwh} 公斤換算` },
    { icon: CalendarClock, value: `${formatNumber(Math.min(...paybacks), 1)}–${formatNumber(Math.max(...paybacks), 1)} 年`, label: '來源公布的回收年限' },
    { icon: Cog, value: `${new Set(PUBLIC_CASES.map((c) => c.equip)).size} 類`, label: '設備，包括照明、空壓機和冰水主機' },
  ]
  return (
    <section aria-label="公開案例的成效" className="bleed bg-sunken">
      <div className="gutter mx-auto grid max-w-[1200px] gap-12 py-20 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <div className="flex flex-col items-start gap-5">
          <h2 className={BIG_TITLE}>改善之後，差別有多大</h2>
          <p className="text-ink-soft sm:text-lg">這些工廠已經做完改善，數字由經濟部能源署公布。他們沒有使用綠媒。</p>
          <ButtonLink to={paths.publicCases()} size="lg">
            看每一件的出處
          </ButtonLink>
        </div>
        <dl className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col">
              <dd className="flex items-center gap-2.5 font-display text-3xl font-bold whitespace-nowrap text-ink xl:text-4xl">
                <s.icon className="size-9 shrink-0 text-brand-strong" strokeWidth={1.4} aria-hidden />
                {s.value}
              </dd>
              <dt className="order-last mt-2 text-balance text-ink-soft">{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/** One lighting, one motor, one chiller case: none repeats the featured vendor's compressor photo. */
const STORY_IDS = ['pc01', 'pc08', 'pc06']

/** Pictures and stories in a checkerboard that hangs over the edge of a green band. */
function PublicStories() {
  const stories = STORY_IDS.map((id) => PUBLIC_CASES.find((c) => c.id === id)).filter((c) => c != null)
  return (
    <section aria-label="真實案例" className="bleed bg-brand-soft">
      <div className="gutter mx-auto max-w-[1200px] py-16 sm:py-24">
        <h2 className="mb-10 text-center font-display text-3xl font-bold text-ink sm:text-4xl">他們換了什麼設備</h2>
        <ul className="grid shadow-card md:grid-cols-3">
          {stories.map((c, i) => (
            <li key={c.id} className={cx('flex flex-col bg-surface', i === 1 && 'md:flex-col-reverse')}>
              <div className="aspect-square overflow-hidden">
                <EquipmentScene equip={c.equip} />
              </div>
              <div className="flex flex-col items-center justify-center gap-4 px-6 py-10 text-center md:aspect-square md:py-4">
                <h3 className="font-display text-2xl font-bold text-ink">{c.title}</h3>
                <span className="h-1 w-12 bg-brand" aria-hidden />
                <p className="text-ink-soft">
                  {c.industry}，投資 <span className="whitespace-nowrap">{formatNtd(c.investmentNtd)}</span>
                  {c.savedNtdPerYear != null ? (
                    <>
                      ，每年省 <span className="whitespace-nowrap">{formatNtd(c.savedNtdPerYear)}</span>
                    </>
                  ) : null}
                  {c.reportedPaybackYears != null ? `，${formatNumber(c.reportedPaybackYears, 1)} 年回本。` : '。'}
                </p>
                <a href={c.source.url} target="_blank" rel="noreferrer noopener" className={TEXT_LINK}>
                  看能源署原始案例
                  <span className="sr-only">：{c.title}（另開新視窗）</span>
                </a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

interface InstallItem {
  install: VendorCollection['installs'][number]
  collection: VendorCollection
}

/** One case told large, then three smaller ones beside each other. */
function MoreInstalls({ items }: { items: InstallItem[] }) {
  const [lead, ...rest] = items
  if (!lead) return null
  const { install, collection } = lead
  const facts = [
    { label: '節電', value: install.savingPct != null ? `${install.savingPct}%` : '—' },
    { label: '總工期', value: `${install.totalDays} 天` },
  ]
  return (
    <section className="flex flex-col gap-6 py-20 sm:py-28" aria-label="更多設備的安裝紀錄">
      <h2 className={BIG_TITLE}>更多設備的安裝紀錄</h2>
      <Link to={paths.vendorInstall(install.vendorId, install.id)} className="group grid border border-line bg-surface transition-colors duration-200 hover:border-brand-strong lg:grid-cols-[2fr_1fr]">
        <span className="block aspect-[4/3] overflow-hidden lg:aspect-[16/11]">
          <span className="block size-full transition-transform duration-500 ease-out group-hover:scale-[1.03]">
            <EquipmentScene equip={install.equip} />
          </span>
        </span>
        <span className="flex flex-col justify-center gap-4 p-6">
          <span className="flex flex-wrap items-center gap-2 font-bold text-ink">
            {SPECIALTY_LABEL[install.equip]}
            {collection.vendor.isDemo ? <DemoBadge /> : null}
          </span>
          <span className="font-display text-2xl leading-snug font-bold text-ink group-hover:text-brand-strong">{install.title}</span>
          <span className="text-ink-soft">{collection.vendor.name}</span>
          <span className="flex gap-10 border-t border-line-strong pt-4">
            {facts.map((f) => (
              <span key={f.label} className="flex flex-col">
                <span className="text-sm text-muted">{f.label}</span>
                <span className="font-display text-2xl font-bold text-ink">{f.value}</span>
              </span>
            ))}
          </span>
        </span>
      </Link>
      <ul className="grid gap-6 sm:grid-cols-3">
        {rest.map((it) => (
          <li key={it.install.id}>
            <InstallCard install={it.install} vendorName={it.collection.vendor.name} isDemo={it.collection.vendor.isDemo} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function LatestInstalls({ items }: { items: InstallItem[] }) {
  const picks = photoPicks(items.map((x) => x.install.equip))
  return (
    <section className="flex flex-col gap-8" aria-label="最新安裝紀錄">
      <h2 className={BIG_TITLE}>最新安裝紀錄</h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
        {items.map(({ install, collection }, k) => (
          <li key={install.id}>
            <InstallCard install={install} vendorName={collection.vendor.name} isDemo={collection.vendor.isDemo} pick={picks[k]} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function AllCollections({ collections }: { collections: VendorCollection[] }) {
  const picks = photoPicks(collections.map((c) => collectionEquip(c.vendor, c.stats)))
  return (
    <section className="flex flex-col gap-8" aria-label="全部廠商系列">
      <h2 className={BIG_TITLE}>全部廠商系列</h2>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((c, k) => (
          <li key={c.vendor.id}>
            <VendorCollectionCard vendor={c.vendor} stats={c.stats} rating={c.rating} pick={picks[k]} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function WaysToStart({ needTo, showVendor }: { needTo: string; showVendor: boolean }) {
  const ways = [
    { to: paths.billCheckup(), title: '檢查電費', body: '手邊有電費單，想知道有沒有多繳。', go: '填電費單', picture: <Scene kind="grid" light="dusk" /> },
    { to: needTo, title: '提出需求', body: '設備老舊或電費太高，想請人來看。', go: '寫下需求', picture: <StepScene step="survey" /> },
    { to: paths.carbon(), title: '交代碳排', body: '客戶要求提供碳排放數據。', go: '開始盤查', picture: <Scene kind="forest" /> },
    showVendor
      ? { to: paths.register('vendor'), title: '加入廠商', body: '你是節能廠商，想讓工廠看到實績。', go: '登錄公司', picture: <Scene kind="estate" light="dawn" /> }
      : { to: paths.publicCases(), title: '參考別人', body: '想先看同類設備花多少、多久回本。', go: '看回本數字', picture: <Scene kind="solar" /> },
  ]
  return (
    <section aria-label="從哪裡開始" className="flex flex-col gap-10 py-20 sm:py-28">
      <h2 className={cx(BIG_TITLE, 'text-center')}>你現在遇到哪一種情況？</h2>
      <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {ways.map((w) => (
          <li key={w.title}>
            <Link to={w.to} className="group flex h-full flex-col items-center text-center">
              <span className="mb-5 block aspect-square w-full overflow-hidden">{w.picture}</span>
              <span className="font-display text-2xl font-bold text-ink">{w.title}</span>
              <span className="mt-2 text-ink-soft">{w.body}</span>
              <span className="mt-4 font-bold text-brand-strong underline-offset-4 group-hover:underline">{w.go}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Find-near-you band. Lists only counties some vendor serves. */
function CityFinder({ cities }: { cities: string[] }) {
  const navigate = useNavigate()
  const [city, setCity] = useState('')
  return (
    <section aria-label="依縣市找廠商" className="bleed -mb-20 bg-band-strong">
      <form
        className="on-dark gutter mx-auto flex max-w-[1200px] flex-col gap-5 py-12 lg:flex-row lg:items-center lg:justify-between"
        onSubmit={(e) => {
          e.preventDefault()
          navigate(paths.regions(city || undefined))
        }}
      >
        <h2 className="font-display text-3xl font-bold">哪些廠商會到你的工廠？</h2>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-0">
          <select
            aria-label="工廠所在縣市"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="h-14 min-w-64 border border-on-night bg-band-strong px-4 text-lg text-on-night"
          >
            <option value="">選擇縣市</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="submit" className="h-14 bg-on-night px-8 font-bold text-night hover:bg-brand-soft hover:text-night">
            找附近廠商
          </button>
        </div>
      </form>
    </section>
  )
}

function WorkspaceStrip({ company, activeCases }: { company: Company; activeCases: number }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 border-line bg-sunken" aria-label="專屬工作台摘要">
      <div className="flex min-w-0 items-center gap-3">
        <CompanyAvatar name={company.name} id={company.id} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
            {company.role === 'factory' ? '工廠工作台' : '節能廠商工作台'}
            {company.isDemo ? <DemoBadge /> : null}
          </p>
          <p className="font-display font-bold text-ink [overflow-wrap:anywhere]">{company.name}</p>
          <p className="text-xs text-ink-soft">
            進行中案件 <span className="tabular font-mono font-semibold text-ink">{activeCases}</span> 件
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to={paths.me()}>前往我的工作台</ButtonLink>
        {company.role === 'vendor' ? (
          <ButtonLink to={paths.needs()} variant="secondary">
            逛需求市集
          </ButtonLink>
        ) : null}
      </div>
    </Card>
  )
}

/** The spotlight: one collection at a time, picture beside text. */
function FeaturedCarousel({ collections }: { collections: VendorCollection[] }) {
  const [i, setI] = useState(0)
  const idx = Math.min(i, collections.length - 1)
  const c = collections[idx]
  if (!c) return null
  const go = (d: number) => setI((idx + d + collections.length) % collections.length)

  return (
    <section
      aria-label="精選廠商"
      aria-roledescription="輪播"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'ArrowRight') go(1)
      }}
    >
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
        <Link to={paths.vendor(c.vendor.id)} tabIndex={-1} aria-hidden className="block aspect-[4/3] overflow-hidden lg:aspect-[4/5]">
          <EquipmentScene equip={collectionEquip(c.vendor, c.stats)} />
        </Link>
        <div className="flex min-w-0 flex-col items-start gap-5" aria-live="polite">
          <p className="flex flex-wrap items-center gap-2 font-bold text-ink">
            精選廠商
            {c.vendor.isDemo ? <DemoBadge /> : null}
          </p>
          <h2 className="font-display text-3xl leading-tight font-bold text-ink [overflow-wrap:anywhere] sm:text-5xl sm:leading-tight">{c.vendor.name}</h2>
          <p className="text-ink-soft sm:text-lg">{c.vendor.vendor.tagline}</p>
          <dl className="grid w-full grid-cols-3 gap-3 border-y border-line-strong py-5">
            <div>
              <dt className="text-sm text-muted">安裝紀錄</dt>
              <dd className="font-display text-2xl font-bold text-ink sm:text-3xl">{c.stats.count} 件</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">平均節電</dt>
              <dd className="font-display text-2xl font-bold text-brand-strong sm:text-3xl">{c.stats.avgSavingPct != null ? `${c.stats.avgSavingPct}%` : '—'}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">中位工期</dt>
              <dd className="font-display text-2xl font-bold text-ink sm:text-3xl">{c.stats.medianDays != null ? `${c.stats.medianDays} 天` : '—'}</dd>
            </div>
          </dl>
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <ButtonLink to={paths.vendor(c.vendor.id)} size="lg">
              看 {c.stats.count} 件安裝紀錄
            </ButtonLink>
            {collections.length > 1 ? (
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => go(-1)} className={ARROW} aria-label="上一家精選廠商">
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <span className="tabular w-14 text-center font-bold text-ink">
                  {idx + 1} / {collections.length}
                </span>
                <button type="button" onClick={() => go(1)} className={ARROW} aria-label="下一家精選廠商">
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

const ARROW = 'inline-flex size-12 items-center justify-center bg-navy text-on-navy transition-colors duration-150 hover:bg-navy-strong'

/** OpenSea-style ranking: two columns on wide screens (1–5, 6–10). Rows are 56 px links. */
function RankingTable({ collections }: { collections: VendorCollection[] }) {
  const half = Math.ceil(collections.length / 2)
  const cols = [collections.slice(0, half), collections.slice(half)].filter((c) => c.length)
  return (
    <div className="grid gap-x-8 lg:grid-cols-2">
      {cols.map((col, ci) => (
        <div key={ci} className={ci > 0 ? 'lg:block' : undefined}>
          <div className={cx('grid-cols-[2rem_1fr_4rem_4.5rem] gap-3 border-b border-line px-2 pb-2 text-xs text-muted', ci > 0 ? 'hidden lg:grid' : 'hidden sm:grid')} aria-hidden>
            <span>#</span>
            <span>廠商</span>
            <span className="text-right">安裝</span>
            <span className="text-right">平均節電</span>
          </div>
          <ol className="flex flex-col">
            {col.map((c, k) => (
              <li key={c.vendor.id}>
                <Link
                  to={paths.vendor(c.vendor.id)}
                  className="grid min-h-14 grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-sm px-2 py-2 transition-colors duration-150 hover:bg-sunken sm:grid-cols-[2rem_1fr_4rem_4.5rem]"
                >
                  <span className="tabular font-mono text-sm font-bold text-muted">{ci * half + k + 1}</span>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <CompanyAvatar name={c.vendor.name} id={c.vendor.id} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink" title={c.vendor.name}>
                        {c.vendor.name}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-muted">
                        <RatingStars avg={c.rating.avg} count={c.rating.count} showCount={false} className="text-xs" />
                        <span className="sm:hidden">
                          安裝 <span className="tabular font-mono">{c.stats.count}</span> 件
                        </span>
                      </span>
                    </span>
                  </span>
                  <span className="tabular hidden text-right font-mono text-sm text-ink sm:block">{c.stats.count}</span>
                  <span className="tabular text-right font-mono text-sm font-semibold text-brand-strong">
                    {c.stats.avgSavingPct != null ? `${c.stats.avgSavingPct}%` : '—'}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  )
}
