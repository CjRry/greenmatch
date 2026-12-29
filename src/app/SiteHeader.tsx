import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronDown, Menu, MessageSquareHeart, Search, X } from 'lucide-react'
import { paths } from '../core/paths'
import { useSession } from '../core/session'
import { useStoreInfo } from '../core/store/StoreProvider'
import { ButtonLink, cx } from '../ui'
import { BrandMark } from './BrandMark'
import { PersonaSwitcher } from './PersonaSwitcher'
import { menusFor, type MenuGroup } from './siteMenu'

function MenuColumns({ group, onPick }: { group: MenuGroup; onPick: () => void }) {
  return (
    <div className="grid gap-x-12 gap-y-6 sm:grid-cols-2">
      {group.columns.map((col) => (
        <div key={col.heading} className="min-w-44">
          <p className="mb-2 font-bold text-brand-strong">{col.heading}</p>
          <ul>
            {col.links.map((l) => (
              <li key={l.to + l.label}>
                <Link to={l.to} onClick={onPick} className="flex min-h-10 items-center text-ink hover:text-brand-strong hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** One thin green line above the header. Closing it lasts until the page is reloaded. */
export function AnnouncementBar() {
  const { role } = useSession()
  const { readOnly } = useStoreInfo()
  const { pathname } = useLocation()
  const [closed, setClosed] = useState(false)
  if (closed) return null
  const item = readOnly
    ? { text: '你目前只能瀏覽共享資料，無法修改', link: null }
    : role === 'vendor'
      ? { text: '有新的節能需求正在找廠商：', link: { to: paths.needs(), label: '看開放中的需求' } }
      : pathname === '/bill-checkup'
        ? null
        : { text: '超約用電的附加費，一張電費單就看得出來：', link: { to: paths.billCheckup(), label: '免登入健檢' } }
  if (!item) return null
  return (
    <div className="relative bg-band text-center font-display text-sm text-on-night print:hidden sm:text-base">
      <p className="mx-auto max-w-5xl px-12 py-2.5 text-balance">
        {item.text}
        {item.link ? (
          <Link to={item.link.to} className="font-bold underline underline-offset-4">
            {item.link.label}
          </Link>
        ) : null}
      </p>
      <button type="button" aria-label="關閉公告" onClick={() => setClosed(true)} className="absolute top-0 right-1 inline-flex size-11 items-center justify-center">
        <X className="size-5" aria-hidden />
      </button>
    </div>
  )
}

export function SiteHeader() {
  const { role, company } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const menus = menusFor(role, company?.id ?? null)
  const [open, setOpen] = useState<string | null>(null)
  const [mobile, setMobile] = useState(false)
  const [searching, setSearching] = useState(false)
  const [q, setQ] = useState('')
  const [small, setSmall] = useState(false)
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    setOpen(null)
    setMobile(false)
    setSearching(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    const onScroll = () => setSmall((was) => (was ? window.scrollY > 60 : window.scrollY > 180))
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open && !mobile && !searching) return
    const close = () => {
      setOpen(null)
      setMobile(false)
      setSearching(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, mobile, searching])

  const cta =
    role === 'vendor'
      ? { to: paths.needs(), label: '看需求' }
      : { to: role === 'factory' ? paths.newNeed() : `${paths.register('factory')}&mode=quick`, label: '登記需求' }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const term = q.trim()
    navigate(term ? `${paths.home()}?q=${encodeURIComponent(term)}` : paths.vendors())
    setSearching(false)
  }

  return (
    <header ref={root} className="sticky z-40 border-b border-line-strong bg-surface print:hidden" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      <div className={cx('gutter mx-auto flex max-w-[1320px] items-center gap-3 transition-[height] duration-200 lg:gap-8', small ? 'h-16' : 'h-16 lg:h-24')}>
        <button
          type="button"
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center text-ink lg:hidden"
          aria-expanded={mobile}
          aria-controls="mobile-menu"
          aria-label={mobile ? '關閉選單' : '開啟選單'}
          onClick={() => {
            setMobile((x) => !x)
            setSearching(false)
          }}
        >
          {mobile ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
        </button>

        <Link to={paths.home()} className="flex shrink-0 items-center gap-2" aria-label="綠媒 GreenMatch 首頁">
          <BrandMark className={cx('size-8 transition-[width,height] duration-200', !small && 'lg:size-11')} />
          <span className="flex flex-col leading-tight">
            <span className={cx('font-sans font-black text-ink', small ? 'text-lg' : 'text-lg lg:text-2xl')}>綠媒</span>
            <span className={cx('hidden font-sans text-sm font-bold tracking-tight text-brand-strong', small ? 'lg:hidden' : 'lg:block')}>GreenMatch</span>
          </span>
        </Link>

        <nav className="hidden h-full items-stretch lg:flex" aria-label="主要導覽">
          {menus.map((m) => {
            const isOpen = open === m.label
            const here = m.match.some((re) => re.test(location.pathname))
            return (
              <div key={m.label} className="relative flex">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : m.label)}
                  className={cx(
                    'flex items-center gap-1.5 border-y-4 border-t-transparent px-3 text-base font-bold whitespace-nowrap transition-colors xl:px-4',
                    isOpen || here ? 'border-b-brand-strong text-brand-strong' : 'border-b-transparent text-ink hover:text-brand-strong',
                  )}
                >
                  {m.label}
                  <ChevronDown className={cx('size-4 transition-transform duration-200', isOpen && 'rotate-180')} aria-hidden />
                </button>
                {isOpen ? (
                  <div className="absolute top-full left-0 w-max border border-line-strong bg-surface p-8 shadow-card">
                    <MenuColumns group={m} onPick={() => setOpen(null)} />
                  </div>
                ) : null}
              </div>
            )
          })}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-2 lg:gap-3">
          {role !== 'vendor' ? (
            <button
              type="button"
              aria-expanded={searching}
              aria-label={searching ? '關閉搜尋' : '搜尋廠商'}
              onClick={() => {
                setSearching((x) => !x)
                setMobile(false)
                setOpen(null)
              }}
              className="inline-flex size-11 shrink-0 items-center justify-center text-ink hover:text-brand-strong"
            >
              {searching ? <X className="size-6" aria-hidden /> : <Search className="size-6" aria-hidden />}
            </button>
          ) : null}
          <Link
            to={paths.feedback()}
            className="hidden items-center gap-1.5 text-sm font-bold whitespace-nowrap text-ink hover:text-brand-strong xl:inline-flex"
          >
            <MessageSquareHeart className="size-4" aria-hidden />
            試用回饋
          </Link>
          <PersonaSwitcher />
          <ButtonLink to={cta.to} className="max-sm:hidden">
            {cta.label}
          </ButtonLink>
        </div>
      </div>

      {searching ? (
        <form role="search" onSubmit={submit} className="border-t border-line-strong">
          <div className="gutter mx-auto flex max-w-[1320px] items-center gap-3 py-3">
            <input
              type="search"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="輸入設備、產業或縣市"
              placeholder="輸入設備、產業或縣市"
              className="h-12 min-w-0 flex-1 bg-surface text-lg text-ink outline-none placeholder:text-muted"
            />
            <button type="submit" className="h-11 border border-brand-strong px-6 font-bold text-brand-strong hover:bg-brand-strong hover:text-on-brand">
              搜尋
            </button>
          </div>
        </form>
      ) : null}

      {mobile ? (
        <nav id="mobile-menu" aria-label="手機選單" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line-strong bg-surface pb-8 shadow-card lg:hidden">
          <div className="gutter py-3">
            <ButtonLink to={cta.to} size="lg" className="w-full">
              {cta.label}
            </ButtonLink>
          </div>
          {menus.map((m) => (
            <details key={m.label} className="group border-t border-line-strong">
              <summary className="gutter flex min-h-16 cursor-pointer list-none items-center justify-between font-bold text-ink [&::-webkit-details-marker]:hidden">
                {m.label}
                <ChevronDown className="size-5 text-brand-strong transition-transform duration-200 group-open:rotate-180" aria-hidden />
              </summary>
              <div className="gutter pb-5">
                <MenuColumns group={m} onPick={() => setMobile(false)} />
              </div>
            </details>
          ))}
          <Link to={paths.feedback()} className="gutter flex min-h-16 items-center gap-2 border-y border-line-strong font-bold text-ink">
            <MessageSquareHeart className="size-5 text-brand-strong" aria-hidden />
            填寫試用回饋
          </Link>
        </nav>
      ) : null}
    </header>
  )
}
