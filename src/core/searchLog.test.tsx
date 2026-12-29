import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fixtureData } from '../test/fixtures'
import { renderPage } from '../test/renderPage'
import Landing from '../features/market/pages/Landing'
import NeedsBoard from '../features/market/pages/NeedsBoard'
import VendorDirectory from '../features/market/pages/VendorDirectory'
import { logsToPrune, normalizeSearch, SEARCH_LOG_DELAY_MS, SEARCH_LOG_LIMIT } from './searchLog'
import { DbStore } from './store/db'
import { FakeDb } from './store/fakeDb'
import { LocalStore } from './store/local'
import type { DataStore, SearchLog } from './types'

const read = (store: DataStore) =>
  new Promise<readonly SearchLog[]>((resolve) => {
    const off = store.subscribe('searchLogs', (docs) => {
      queueMicrotask(() => off())
      resolve(docs)
    })
  })
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const type = (label: string, value: string) => fireEvent.change(screen.getByPlaceholderText(label), { target: { value } })
const DIRECTORY = '搜尋廠商名稱、服務或認證'

afterEach(() => vi.useRealTimers())

describe('search log helpers', () => {
  it('trims the query, drops empty filters and ignores an empty search', () => {
    expect(normalizeSearch('  空壓機 ', { city: '', equips: ['hvac'], sort: null })).toEqual({ query: '空壓機', filters: { equips: ['hvac'] } })
    expect(normalizeSearch('  ', { city: '', equips: [] })).toBeNull()
  })

  it('prunes the oldest entries first', () => {
    const logs = ['2026-03', '2026-01', '2026-02'].map((at) => ({ id: at, at }))
    expect(logsToPrune(logs, 2)).toEqual(['2026-01'])
    expect(logsToPrune(logs, 3)).toEqual([])
  })
})

describe('useSearchLog on the search pages', () => {
  it('saves one entry after typing pauses in the vendor directory', async () => {
    vi.useFakeTimers()
    const { store } = renderPage(<VendorDirectory />, { companyId: 'f01' })
    await wait(0)
    type(DIRECTORY, '空')
    await wait(300)
    type(DIRECTORY, '冷凍')
    await wait(SEARCH_LOG_DELAY_MS)
    const logs = await read(store)
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ companyId: 'f01', role: 'factory', source: 'vendor_directory', query: '冷凍', filters: {} })
    expect(logs[0].resultCount).toBeGreaterThan(0)
  })

  it('saves a home search and a needs board search, signed out', async () => {
    vi.useFakeTimers()
    const home = renderPage(<Landing />)
    await wait(0)
    type('例如：空壓機、食品加工、台南', '台南')
    fireEvent.click(screen.getByRole('button', { name: '搜尋廠商' }))
    await wait(SEARCH_LOG_DELAY_MS)
    expect(await read(home.store)).toMatchObject([{ companyId: null, role: null, source: 'home', query: '台南' }])
    home.unmount()

    const board = renderPage(<NeedsBoard />)
    await wait(0)
    type('搜尋標題、工廠名稱或問題', '空壓機')
    await wait(SEARCH_LOG_DELAY_MS)
    expect(await read(board.store)).toMatchObject([{ source: 'needs_board', query: '空壓機' }])
  })

  it('saves a pending search when the viewer leaves the page, and nothing for just opening it', async () => {
    vi.useFakeTimers()
    const { store, unmount } = renderPage(<VendorDirectory />, { url: '/?specialty=hvac' })
    await wait(SEARCH_LOG_DELAY_MS)
    expect(await read(store)).toEqual([])
    type(DIRECTORY, '冷凍')
    unmount()
    await wait(0)
    expect(await read(store)).toMatchObject([{ query: '冷凍', filters: { specialty: ['hvac'] } }])
  })

  it('keeps at most the limit, dropping the oldest', async () => {
    vi.useFakeTimers()
    const searchLogs: SearchLog[] = Array.from({ length: SEARCH_LOG_LIMIT }, (_, i) => ({
      id: `s${i}`, companyId: null, role: null, source: 'home', query: `q${i}`, filters: {}, resultCount: 0, at: new Date(1_700_000_000_000 + i * 1000).toISOString(),
    }))
    const store = new LocalStore({ seed: () => ({ ...fixtureData(), searchLogs }), persist: false })
    renderPage(<VendorDirectory />, { store })
    await wait(0)
    type(DIRECTORY, '冷凍')
    await wait(SEARCH_LOG_DELAY_MS)
    const ids = (await read(store)).map((l) => l.id)
    expect(ids).toHaveLength(SEARCH_LOG_LIMIT)
    expect(ids).not.toContain('s0')
    expect(ids).toContain('s1')
  })

  it('records nothing on the shared db', async () => {
    vi.useFakeTimers()
    const store = new DbStore(new FakeDb(fixtureData()) as unknown as DB, 'db')
    renderPage(<VendorDirectory />, { store })
    await wait(10)
    type(DIRECTORY, '冷凍')
    await wait(SEARCH_LOG_DELAY_MS + 1000)
    const p = read(store)
    await wait(10)
    expect(await p).toEqual([])
  })
})
