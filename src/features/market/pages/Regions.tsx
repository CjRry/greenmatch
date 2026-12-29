import { useMemo, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { MapPin } from 'lucide-react'
import { CITIES, CITY_INFO, REGIONS, isCity, type City } from '../../../core/constants/geo'
import { paths } from '../../../core/paths'
import { useCollection } from '../../../core/store/StoreProvider'
import { ButtonLink, EmptyState, PageHeader, Select, Skeleton, VendorCollectionCard, cx } from '../../../ui'
import { NeedCard } from '../components/NeedCard'
import { buildCollections } from '../lib/collections'
import { openNeeds } from '../lib/filters'

/** Rough coastline as [lat, lng], enough to recognise the island at this size. */
const COAST: [number, number][] = [
  [25.29, 121.53], [25.13, 121.75], [25.01, 122.0], [24.86, 121.83], [24.6, 121.87], [24.33, 121.78], [23.97, 121.63], [23.5, 121.51], [23.1, 121.39], [22.75, 121.19],
  [22.35, 120.92], [21.91, 120.86], [21.97, 120.72], [22.35, 120.6], [22.47, 120.43], [22.63, 120.26], [23.0, 120.05], [23.3, 120.1], [23.6, 120.15], [23.85, 120.27],
  [24.2, 120.48], [24.6, 120.7], [24.85, 120.93], [25.06, 121.08], [25.16, 121.4],
]
const px = (lng: number) => (lng - 119.3) * 165
const py = (lat: number) => (25.45 - lat) * 182
const ISLAND = `M${COAST.map(([la, ln]) => `${px(ln).toFixed(1)} ${py(la).toFixed(1)}`).join(' L')} Z`
/** Kinmen and Matsu sit off the map, so they are only in the list. */
const ON_MAP = CITIES.filter((c) => CITY_INFO[c].lng > 119.4 && CITY_INFO[c].lat < 25.4)

/** 依縣市找廠商: pick a county on the map or in the list, see who serves it and who is asking. */
export default function Regions() {
  const companies = useCollection('companies')
  const reviews = useCollection('reviews')
  const needs = useCollection('needs')
  const [params, setParams] = useSearchParams()
  const raw = params.get('city')
  const city: City = isCity(raw) ? raw : '台南市'
  const pick = (c: string) => setParams({ city: c }, { replace: true })

  const all = useMemo(() => (companies && reviews ? buildCollections(companies, reviews) : undefined), [companies, reviews])
  const countOf = useMemo(() => {
    const m = new Map<City, number>()
    for (const c of all ?? []) for (const s of c.vendor.vendor.serviceCities) m.set(s, (m.get(s) ?? 0) + 1)
    return m
  }, [all])
  const serving = useMemo(() => all?.filter((c) => c.vendor.vendor.serviceCities.includes(city)), [all, city])
  const asking = useMemo(() => {
    const byId = new Map((companies ?? []).map((c) => [c.id, c]))
    return openNeeds(needs ?? [])
      .map((need) => ({ need, factory: byId.get(need.factoryId) }))
      .filter((x) => x.factory?.city === city)
  }, [needs, companies, city])

  const onKey = (c: City) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(c)
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader title="找你附近的節能廠商" description="選工廠所在的縣市，看哪些廠商會到你那裡場勘。" breadcrumbs={[{ label: '首頁', to: paths.home() }, { label: '依縣市找廠商' }]} />

      <div className="grid gap-10 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col gap-6 self-start lg:sticky lg:top-24">
          <label className="flex flex-col gap-2 font-bold text-ink">
            工廠所在縣市
            <Select value={city} onChange={(e) => pick(e.target.value)} className="h-14 text-lg font-normal">
              {REGIONS.map((r) => (
                <optgroup key={r} label={r}>
                  {CITIES.filter((c) => CITY_INFO[c].region === r).map((c) => (
                    <option key={c} value={c}>
                      {c}（{countOf.get(c) ?? 0} 家）
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </label>
          <svg viewBox="0 0 470 670" className="mx-auto hidden w-full max-w-sm sm:block" role="group" aria-label="台灣各縣市服務廠商數">
            <path d={ISLAND} fill="var(--gm-brand-soft)" stroke="var(--gm-brand)" strokeWidth="2" strokeLinejoin="round" />
            {ON_MAP.map((c) => {
              const n = countOf.get(c) ?? 0
              const on = c === city
              const { lat, lng } = CITY_INFO[c]
              return (
                <g
                  key={c}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={`${c}，${n} 家廠商服務`}
                  onClick={() => pick(c)}
                  onKeyDown={onKey(c)}
                  transform={`translate(${px(lng)} ${py(lat)})`}
                  className="cursor-pointer"
                >
                  <title>{`${c}：${n} 家`}</title>
                  <circle r="16" fill="transparent" />
                  <circle r={on ? 13 : 5 + Math.min(n, 9) * 0.55} fill={on ? 'var(--gm-navy)' : 'var(--gm-brand)'} stroke="var(--gm-surface)" strokeWidth="2.5" />
                  {on ? (
                    <text y="-20" textAnchor="middle" fontSize="19" fontWeight="700" fill="var(--gm-ink)" stroke="var(--gm-surface)" strokeWidth="5" paintOrder="stroke">
                      {c}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        </div>

        <div className="flex min-w-0 flex-col gap-14">
          <section aria-label={`服務${city}的廠商`} className="flex flex-col gap-6">
            <h2 className="font-display text-3xl font-bold text-ink">
              {serving ? `${serving.length} 家廠商服務${city}` : `服務${city}的廠商`}
            </h2>
            {serving === undefined ? (
              <div aria-busy="true" aria-label="載入中" className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-56" />
                <Skeleton className="h-56" />
              </div>
            ) : serving.length === 0 ? (
              <EmptyState
                icon={<MapPin className="size-6" aria-hidden />}
                title={`還沒有廠商把${city}列為服務地區`}
                body="可以改選鄰近縣市，或到廠商名錄看有全台服務網的公開廠商。"
                action={<ButtonLink to={paths.vendors()}>看廠商名錄</ButtonLink>}
              />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {serving.map((c) => (
                  <li key={c.vendor.id}>
                    <VendorCollectionCard vendor={c.vendor} stats={c.stats} rating={c.rating} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          {asking.length ? (
            <section aria-label={`${city}的開放需求`} className="flex flex-col gap-6">
              <h2 className={cx('font-display text-3xl font-bold text-ink')}>{city}的工廠正在找</h2>
              <ul className="flex flex-col gap-4">
                {asking.map(({ need, factory }) => (
                  <li key={need.id}>
                    <NeedCard need={need} factoryName={factory?.name} factoryDoc={factory} compact />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  )
}
