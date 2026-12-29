import { Link, useLocation } from 'react-router'
import { paths } from '../core/paths'
import { useSession } from '../core/session'
import { BrandMark } from './BrandMark'
import { ModeBanner } from './ModeBanner'

export function SiteFooter() {
  const { role } = useSession()
  const { pathname } = useLocation()
  // These pages are for real use without signing in; the demo-data line would only confuse there.
  const showMode = Boolean(role) || !/^\/(bill-checkup|about|methodology)$/.test(pathname)
  const columns = [
    {
      heading: '開始改善',
      links: [
        ...(role === 'vendor' ? [] : [{ to: paths.billCheckup(), label: '電費單健檢' }, { to: paths.regions(), label: '依縣市找廠商' }]),
        { to: paths.howItWorks(), label: '節能改善流程' },
        { to: paths.needs(), label: '需求市集' },
      ],
    },
    {
      heading: '案例',
      links: [
        { to: paths.library(), label: '案例儲存庫' },
        { to: paths.publicCases(), label: '真實公開案例' },
        { to: paths.library('demo'), label: '示範體驗' },
      ],
    },
    {
      heading: '關於綠媒',
      links: [
        { to: paths.about(), label: '關於我們與資料隱私' },
        { to: paths.methodology(), label: '方法與公式出處' },
        { to: paths.faq(), label: '常見問題' },
      ],
    },
  ]
  return (
    <footer className="bg-night text-on-night print:hidden">
      <div className="gutter mx-auto max-w-[1200px]">
        <div className="grid gap-10 py-14 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_1.5fr] lg:py-20">
          {columns.map((c) => (
            <div key={c.heading}>
              <p className="mb-4 font-display text-xl font-bold">{c.heading}</p>
              <ul>
                {c.links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="flex min-h-10 items-center text-on-night-soft hover:text-on-night hover:underline">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {role === 'vendor' ? (
            <div className="border-t-4 border-brand pt-6 sm:col-span-3 lg:col-span-1">
              <p className="font-display text-2xl font-bold">讓工廠看到你的實績</p>
              <p className="mt-2 text-on-night-soft">補上完工案例和節電數字，工廠會在你的系列頁看到。</p>
              <Link to={paths.profile()} className="mt-5 inline-flex h-12 items-center border border-on-night px-6 font-bold hover:bg-on-night hover:text-night">
                更新公司資料
              </Link>
            </div>
          ) : (
            <div className="border-t-4 border-brand pt-6 sm:col-span-3 lg:col-span-1">
              <p className="font-display text-2xl font-bold">手邊有電費單嗎？</p>
              <p className="mt-2 text-on-night-soft">填 5–6 個數字，就能看出有沒有超約附加費和功因加收。不用登入。</p>
              <Link to={paths.billCheckup()} className="mt-5 inline-flex h-12 items-center border border-on-night px-6 font-bold hover:bg-on-night hover:text-night">
                檢查我的電費單
              </Link>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4 border-t border-night-line py-8 text-sm text-on-night-soft">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="flex items-center gap-2">
              <span className="bg-surface p-1">
                <BrandMark className="size-7" />
              </span>
              <span className="text-lg font-black text-on-night">綠媒</span>
              <span className="font-bold text-on-night">GreenMatch</span>
            </span>
          </div>
          {showMode ? <ModeBanner /> : null}
          <p>國立成功大學・2026 全國 AI 專題創意競賽參賽作品</p>
        </div>
      </div>
    </footer>
  )
}
