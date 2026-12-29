import { useEffect, useRef } from 'react'
import { nowIso } from './format'
import { sendToSearchDb } from './searchDb'
import { useSession } from './session'
import { useCollection, useStore, useStoreInfo } from './store/StoreProvider'
import type { SearchLog, SearchSource } from './types'

/** Oldest entries beyond this are removed, so browser storage does not fill up. */
export const SEARCH_LOG_LIMIT = 500
export const SEARCH_LOG_DELAY_MS = 1200
const MAX_QUERY_LENGTH = 200

type RawFilters = Record<string, string | readonly string[] | null | undefined>

/** Trim the query and drop empty filters. Returns null when nothing is being searched. */
export function normalizeSearch(query: string, filters: RawFilters): Pick<SearchLog, 'query' | 'filters'> | null {
  const q = query.trim().slice(0, MAX_QUERY_LENGTH)
  const kept: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(filters)) {
    const list = (typeof v === 'string' ? [v] : [...(v ?? [])]).filter(Boolean)
    if (list.length) kept[k] = list
  }
  return q || Object.keys(kept).length ? { query: q, filters: kept } : null
}

/** Ids to delete so that `limit` entries remain, oldest first. */
export function logsToPrune(logs: readonly Pick<SearchLog, 'id' | 'at'>[], limit = SEARCH_LOG_LIMIT): string[] {
  return [...logs]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, Math.max(0, logs.length - limit))
    .map((l) => l.id)
}

/**
 * Save what the viewer searches for in `searchLogs` and, under `npm run dev`, the local SQLite database. Waits until typing pauses, or saves on leaving the
 * page. The state a page opens with is not a new search, so it is not saved.
 * Never records on the shared db, where every viewer could read everyone's searches.
 */
export function useSearchLog(input: { source: SearchSource; query: string; filters: RawFilters; resultCount: number }): void {
  const store = useStore()
  const { mode, readOnly } = useStoreInfo()
  const { companyId, role } = useSession()
  const logs = useCollection('searchLogs')
  const enabled = mode !== 'db' && !readOnly
  const search = normalizeSearch(input.query, input.filters)
  const key = JSON.stringify(search)

  const save = async () => {
    if (!search || !enabled) return
    try {
      const log: SearchLog = {
        id: store.newId('search'),
        companyId,
        role,
        source: input.source,
        ...search,
        resultCount: input.resultCount,
        at: nowIso(),
      }
      await Promise.all([store.set('searchLogs', log), sendToSearchDb(log)])
      for (const id of logsToPrune(logs ?? [], SEARCH_LOG_LIMIT - 1)) await store.remove('searchLogs', id)
    } catch {
      // The log is a by-product: a failed write must not interrupt the search itself.
    }
  }
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })

  const lastKey = useRef(key)
  const pending = useRef(false)
  useEffect(() => {
    if (lastKey.current === key) return
    lastKey.current = key
    pending.current = true
    const timer = setTimeout(() => {
      pending.current = false
      void latest.current()
    }, SEARCH_LOG_DELAY_MS)
    return () => clearTimeout(timer)
  }, [key])

  useEffect(
    () => () => {
      if (!pending.current) return
      pending.current = false
      void latest.current()
    },
    [],
  )
}
