import type { RecommendChoice, SearchLog } from './types'

/** Client for the local SQLite database (scripts/search-db.mjs). It exists only under `npm run dev`. */
const SEARCHES = '/api/search-logs'
const CHOICES = '/api/recommend-choices'
export const hasSearchDb = import.meta.env.DEV && import.meta.env.MODE !== 'test'

async function post(endpoint: string, row: SearchLog | RecommendChoice): Promise<void> {
  if (!hasSearchDb) return
  // keepalive: a row saved while leaving a page must still arrive.
  await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(row), keepalive: true })
}

export const sendToSearchDb = (log: SearchLog) => post(SEARCHES, log)
export const sendToChoiceDb = (choice: RecommendChoice) => post(CHOICES, choice)

/** Clears both searches and recommendation choices. */
export async function clearSearchDb(): Promise<void> {
  if (!hasSearchDb) return
  for (const endpoint of [SEARCHES, CHOICES]) {
    const res = await fetch(endpoint, { method: 'DELETE' })
    if (!res.ok) throw new Error(`search db ${res.status}`)
  }
}
