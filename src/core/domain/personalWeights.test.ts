import { describe, expect, it } from 'vitest'
import { fixtureData } from '../../test/fixtures'
import type { Factory, RecommendFeedback, Vendor } from '../types'
import { DEFAULT_WEIGHTS, FACTOR_KEYS, rankVendors } from './matching'
import { feedbackVotes, mostRaised, personalFor, personalWeights } from './personalWeights'

const data = fixtureData()
const companies = data.companies!
const reviews = data.reviews!
const f02 = companies.find((c) => c.id === 'f02') as Factory
const need = { form: { ...data.needs![0].form, items: [{ equip: 'air_compressor' as const, quantity: 1, ageYears: null, ageText: null }] }, scale: f02.factory.scale, interestedVendorIds: [] }
const rank = (personal?: Parameters<typeof rankVendors>[7]) => rankVendors(need, f02, companies, reviews, undefined, [], [], personal)
const none = { scale: 0, track: 0, specialty: 0, rating: 0, distance: 0 }
const row = (over: Partial<RecommendFeedback>): RecommendFeedback => ({ id: 'x', factoryId: 'f02', caseId: 'k1', vendorId: 'v01', fits: false, reason: null, votes: none, at: '2026-12-29T00:00:00.000Z', ...over })
const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0)

describe('personalWeights', () => {
  it('equals the survey weights, and ranks the same, without feedback', () => {
    expect(personalWeights([])).toEqual(DEFAULT_WEIGHTS)
    expect(mostRaised(personalWeights([]))).toBeNull()
    expect(rank(personalFor([], 'f02', 'k1'))).toEqual(rank())
  })

  it('a reason adds 4 votes to its condition: distance (2 + 4) ÷ 20', () => {
    const [a, b] = rank()
    const w = personalWeights([{ votes: feedbackVotes(false, 'distance', a, b) }])
    expect(w.distance).toBeCloseTo(0.3, 9)
    expect(sum(w)).toBeCloseTo(1, 9)
    expect(mostRaised(w)).toBe('distance')
  })

  it('「適合」 splits 2 votes over the conditions where the vendor leads, and 其他原因 changes no weight', () => {
    const [a, b] = rank()
    const votes = feedbackVotes(true, null, a, b)
    for (const k of FACTOR_KEYS) if (votes[k] > 0) expect(a.factors[k].s).toBeGreaterThan(b.factors[k].s)
    expect(sum(votes)).toBeCloseTo(2, 9)
    expect(sum(feedbackVotes(true, null, a, a))).toBe(0)
    expect(sum(feedbackVotes(false, null, a, b))).toBe(0)
  })

  it('never lets personal votes outweigh the survey', () => {
    const many = Array.from({ length: 50 }, () => ({ votes: { ...none, distance: 4 } }))
    expect(personalWeights(many).distance).toBeCloseTo((2 + 16) / 32, 9)
  })

  it('learns across cases but turns a vendor down only in the case it was tapped in, and only for that factory', () => {
    const rows = [row({ votes: { ...none, distance: 4 } })]
    expect(personalFor(rows, 'f02', 'k1').dismissed).toEqual(['v01'])
    expect(personalFor(rows, 'f02', 'k2').dismissed).toEqual([])
    expect(personalFor(rows, 'f02', 'k2').weights.distance).toBeCloseTo(0.3, 9)
    expect(personalFor(rows, 'f01', 'k1').weights).toEqual(DEFAULT_WEIGHTS)
  })
})

describe('rankVendors with personal weights', () => {
  it('swaps a turned-down vendor for the next one, but keeps it when nobody else is left', () => {
    const [first, second] = rank()
    const swapped = rank({ weights: DEFAULT_WEIGHTS, dismissed: [first.vendorId] })
    expect(swapped).toHaveLength(2)
    expect(swapped.map((r) => r.vendorId)).not.toContain(first.vendorId)
    expect(swapped[0].vendorId).toBe(second.vendorId)
    const pair = companies.filter((c) => c.id === first.vendorId || c.id === second.vendorId)
    const kept = rankVendors(need, f02, pair, reviews, undefined, [], [], { weights: DEFAULT_WEIGHTS, dismissed: [first.vendorId] })
    expect(kept.map((r) => r.vendorId)).toEqual([second.vendorId, first.vendorId])
  })

  it('lets the factory\'s own weights decide between vendors the model scores the same', () => {
    const base = companies.find((c) => c.id === 'v01') as Vendor
    const near: Vendor = { ...base, id: 'near', city: f02.city, vendor: { ...base.vendor, completedCases: 1, servedIndustries: [], portfolio: [] } }
    const busy: Vendor = { ...base, id: 'busy', city: '台北市', vendor: { ...base.vendor, serviceCities: [], completedCases: 80, portfolio: [] } }
    const order = (weights: typeof DEFAULT_WEIGHTS) => rankVendors(need, f02, [near, busy], [], undefined, [], [], { weights, dismissed: [] }).map((r) => r.vendorId)
    expect(order(personalWeights([{ votes: { ...none, distance: 16 } }]))[0]).toBe('near')
    expect(order(personalWeights([{ votes: { ...none, track: 16 } }]))[0]).toBe('busy')
  })
})
