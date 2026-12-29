import { useCallback } from 'react'
import { FACTOR_KEYS } from './domain/matching'
import { nowIso } from './format'
import { sendToChoiceDb } from './searchDb'
import { SEARCH_LOG_LIMIT, logsToPrune } from './searchLog'
import { useCollection, useStore, useStoreInfo } from './store/StoreProvider'
import type { Case, ChoiceReason, FactorKey, Recommendation, RecommendChoice } from './types'

type Shown = Pick<RecommendChoice, 'shown' | 'weights' | 'ranking'>

/** What the factory had in front of it: the vendors in order, their scores and the weights in use. */
export function shownRecommendations(recs: readonly Recommendation[]): Shown {
  const byRank = [...recs].sort((a, b) => a.rank - b.rank)
  const perFactor = <T,>(read: (k: FactorKey) => T) => Object.fromEntries(FACTOR_KEYS.map((k) => [k, read(k)])) as Record<FactorKey, T>
  return {
    ranking: byRank.length > 0 && byRank.every((r) => r.model) ? 'model' : 'weights',
    weights: byRank.length ? perFactor((k) => byRank[0].factors[k].w) : null,
    shown: byRank.map((r) => ({
      vendorId: r.vendorId,
      rank: r.rank,
      score: r.score,
      modelScore: r.model?.score ?? null,
      factors: perFactor((k) => r.factors[k].s),
    })),
  }
}

export interface ChoiceInput {
  c: Pick<Case, 'id' | 'factoryId' | 'isDemo'>
  action: RecommendChoice['action']
  /** The recommendations on screen when the factory acted. */
  recs: readonly Recommendation[]
  /** Who could be picked. Defaults to every vendor shown; at the quote stage, only those that quoted. */
  options?: readonly string[]
  vendorIds: readonly string[]
  reason?: ChoiceReason | null
}

/**
 * Returns a function that appends one factory decision to `recommendChoices` and, under `npm run dev`, the local SQLite
 * database. It only records: nothing reads it when ranking. Never records on the shared db, where every viewer could
 * read it. A failed write is ignored, so it cannot interrupt the decision itself.
 */
export function useRecordChoice(): (input: ChoiceInput) => Promise<void> {
  const store = useStore()
  const { mode, readOnly } = useStoreInfo()
  const saved = useCollection('recommendChoices')
  return useCallback(
    async ({ c, action, recs, options, vendorIds, reason = null }) => {
      if (mode === 'db' || readOnly) return
      const row: RecommendChoice = {
        id: store.newId('choice'),
        at: nowIso(),
        caseId: c.id,
        factoryId: c.factoryId,
        action,
        ...shownRecommendations(recs),
        options: [...(options ?? recs.map((r) => r.vendorId))],
        vendorIds: [...vendorIds],
        reason,
        isDemo: c.isDemo === true,
      }
      await Promise.allSettled([store.set('recommendChoices', row), sendToChoiceDb(row)])
      await Promise.allSettled(logsToPrune(saved ?? [], SEARCH_LOG_LIMIT - 1).map((id) => store.remove('recommendChoices', id)))
    },
    [store, mode, readOnly, saved],
  )
}
