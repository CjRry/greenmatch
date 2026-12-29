/**
 * Personal ranking weights. A tap on a recommended vendor counts as extra votes on top of the 16 survey votes, so the
 * weights start at the survey average and move towards what this factory cares about. Pure.
 */
import type { FactorKey, Recommendation, RecommendFeedback } from '../types'
import { DEFAULT_WEIGHTS, FACTOR_KEYS, SURVEY_VOTES } from './matching'

type Votes = Record<FactorKey, number>

/** A named reason (「距離太遠」) says exactly what matters, so it counts for more than 「適合」. */
export const REASON_VOTES = 4
export const FITS_VOTES = 2
/** Personal votes never outweigh the survey, so a few odd taps cannot take over. */
export const MAX_PERSONAL_VOTES = Object.values(SURVEY_VOTES).reduce((a, b) => a + b, 0)

const noVotes = (): Votes => ({ scale: 0, track: 0, specialty: 0, rating: 0, distance: 0 })

/**
 * 「不適合」 with a reason votes for that condition; without one it only swaps the vendor.
 * 「適合」 votes for the conditions where this vendor beats the other one shown.
 */
export function feedbackVotes(fits: boolean, reason: FactorKey | null, rec: Pick<Recommendation, 'factors'>, other?: Pick<Recommendation, 'factors'>): Votes {
  const votes = noVotes()
  if (!fits) {
    if (reason) votes[reason] = REASON_VOTES
    return votes
  }
  if (!other) return votes
  const lead = FACTOR_KEYS.map((k) => Math.max(0, rec.factors[k].s - other.factors[k].s))
  const total = lead.reduce((a, b) => a + b, 0)
  if (total > 0) FACTOR_KEYS.forEach((k, i) => (votes[k] = (FITS_VOTES * lead[i]) / total))
  return votes
}

/** Survey votes plus this factory's own votes, as weights that add up to 1. */
export function personalWeights(feedback: readonly Pick<RecommendFeedback, 'votes'>[]): Votes {
  const own = noVotes()
  for (const f of feedback) for (const k of FACTOR_KEYS) own[k] += f.votes[k]
  const total = FACTOR_KEYS.reduce((a, k) => a + own[k], 0)
  if (!total) return { ...DEFAULT_WEIGHTS }
  const scale = Math.min(1, MAX_PERSONAL_VOTES / total)
  const sum = MAX_PERSONAL_VOTES + total * scale
  for (const k of FACTOR_KEYS) own[k] = (SURVEY_VOTES[k] + own[k] * scale) / sum
  return own
}

export interface Personal {
  weights: Votes
  /** Vendors this factory turned down for this case. */
  dismissed: string[]
}

/** What `rankVendors` needs to rank one factory's case. Weights use all its feedback, `dismissed` only this case's. */
export function personalFor(feedback: readonly RecommendFeedback[], factoryId: string, caseId: string | null): Personal {
  const mine = feedback.filter((f) => f.factoryId === factoryId)
  return { weights: personalWeights(mine), dismissed: mine.filter((f) => !f.fits && f.caseId === caseId).map((f) => f.vendorId) }
}

/** The condition whose weight rose most, or null while the weights still equal the survey's. */
export function mostRaised(weights: Votes): FactorKey | null {
  const k = FACTOR_KEYS.reduce((a, b) => (weights[b] - DEFAULT_WEIGHTS[b] > weights[a] - DEFAULT_WEIGHTS[a] ? b : a))
  return weights[k] - DEFAULT_WEIGHTS[k] > 1e-9 ? k : null
}
