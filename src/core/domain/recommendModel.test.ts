import { describe, expect, it } from 'vitest'
import { seedData } from '../../data/seed'
import type { Case, Factory, Need } from '../types'
import { DEFAULT_WEIGHTS, rankVendors } from './matching'
import { carryOutChance, decidedOutcomes, vendorRecord, type Outcome } from './recommendModel'

const { companies, reviews, needs, cases } = seedData() as Required<ReturnType<typeof seedData>>
const base = needs.find((n) => n.id === 'n10')! // air compressors only
const factory = companies.find((c) => c.id === base.factoryId) as Factory
const none = { equipRecord: 0, overallRecord: 0 }

/** `n` decided cases where `winner` beat `loser` for the same single item. */
function history(n: number, winner: string, loser: string): { needs: Need[]; cases: Case[] } {
  const ids = Array.from({ length: n }, (_, i) => `h${i}`)
  return {
    needs: ids.map((id) => ({ ...base, id })),
    cases: ids.map((id) => ({ ...cases[0], id, needId: id, stage: 'contract' as const, status: 'active' as const, shortlist: [winner, loser], selectedVendorId: winner })),
  }
}

describe('recommendModel', () => {
  it('matches the training script: intercept + equipment + headcount through the logistic curve', () => {
    // 0.05662 + 0.3819 - 0.04309 × ln(120) = 0.23222 → 0.5578
    expect(carryOutChance('air_compressor', 120, none)).toBeCloseTo(0.5578, 3)
    expect(carryOutChance('air_compressor', 0, none)).toBe(carryOutChance('air_compressor', 120, none))
    expect(carryOutChance('solar_pv', 120, none)).toBeLessThan(0.2)
    expect(carryOutChance('carbon_consulting', 120, none)).toBeGreaterThan(0)
  })

  it('ignores records under 10 decided proposals and shrinks longer ones', () => {
    const rows = (n: number): Outcome[] => Array.from({ length: n }, (_, i) => [{ needId: `${i}`, vendorId: 'a', equip: 'hvac' as const, carriedOut: true }, { needId: `${i}`, vendorId: 'b', equip: 'hvac' as const, carriedOut: false }]).flat()
    expect(vendorRecord('a', 'hvac', rows(9))).toMatchObject({ equipRecord: 0, overallRecord: 0, decided: 9, carriedOut: 9 })
    expect(vendorRecord('a', 'hvac', rows(10)).equipRecord).toBeCloseTo((10 * 0.5) / 30)
    expect(vendorRecord('a', 'hvac', rows(10)).overallRecord).toBeCloseTo((10 * 0.5) / 60)
    expect(vendorRecord('b', 'hvac', rows(10)).equipRecord).toBeCloseTo((-10 * 0.5) / 30)
    expect(vendorRecord('c', 'hvac', rows(10))).toMatchObject({ equipRecord: 0, decided: 0 })
  })

  it('counts only decided cases; a cancelled case is a miss for everyone invited', () => {
    const h = history(1, 'v01', 'v11')
    expect(decidedOutcomes(h.cases, h.needs).map((o) => o.carriedOut)).toEqual([true, false])
    expect(decidedOutcomes([{ ...h.cases[0], stage: 'quote' }], h.needs)).toEqual([])
    expect(decidedOutcomes([{ ...h.cases[0], status: 'cancelled' }], h.needs).map((o) => o.carriedOut)).toEqual([false, false])
    expect(decidedOutcomes(h.cases, [])).toEqual([])
  })

  it('lets a real record overtake the survey score, never on a few cases and never above the main-equipment rule', () => {
    const rank = (n: number) => {
      const h = history(n, 'v11', 'v01')
      return rankVendors(base, factory, companies, reviews, undefined, h.cases, h.needs)
    }
    expect(rank(0)[0].vendorId).toBe('v01')
    expect(rank(9)[0].vendorId).toBe('v01')
    expect(rank(12)[0].vendorId).toBe('v11')
    expect(rank(12)[0].reasonText).toContain('空壓機提案 12 件、成交 12 件')
    // v07 does not do air compressors, whatever its record.
    const h = history(40, 'v07', 'v01')
    expect(rankVendors(base, factory, companies, reviews, undefined, h.cases, h.needs).map((r) => r.vendorId)).not.toContain('v07')
  })

  it('leaves the need\'s own case out of the record', () => {
    const h = history(12, 'v11', 'v01')
    const same = h.cases.map((c) => ({ ...c, needId: base.id }))
    expect(rankVendors(base, factory, companies, reviews, undefined, same, [base])[0].vendorId).toBe('v01')
  })

  it('uses weights instead of the model when the factory sets them', () => {
    const h = history(12, 'v11', 'v01')
    const [first] = rankVendors(base, factory, companies, reviews, DEFAULT_WEIGHTS, h.cases, h.needs)
    expect(first.vendorId).toBe('v01')
    expect(first.model).toBeNull()
  })
})
