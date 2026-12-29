/**
 * The trained half of the ranking. The model (scripts/iac/train_recommender.py) learnt from US factories which
 * provider's proposals get carried out; here the provider is a vendor and its record comes from platform cases.
 */
import { IAC_MODEL } from '../../data/iacModel'
import { stageIndex } from '../constants/stages'
import type { Case, Equip, Need, Specialty } from '../types'

/** One vendor's proposal for one piece of equipment, once the factory has decided. */
export interface Outcome {
  needId: string
  vendorId: string
  equip: Specialty
  /** The factory signed with this vendor and did not cancel. */
  carriedOut: boolean
}

/** Every decided proposal: cases past the quote stage, or cancelled, for each invited vendor. */
export function decidedOutcomes(cases: readonly Case[], needs: readonly Need[]): Outcome[] {
  const byId = new Map(needs.map((n) => [n.id, n]))
  return cases.flatMap((c) => {
    const need = byId.get(c.needId)
    const cancelled = c.status === 'cancelled'
    if (!need || !(cancelled || (c.selectedVendorId && stageIndex(c.stage) > stageIndex('quote')))) return []
    const equips = [...new Set(need.form.items.map((i) => i.equip))]
    return c.shortlist.flatMap((vendorId) => equips.map((equip) => ({ needId: c.needId, vendorId, equip, carriedOut: !cancelled && c.selectedVendorId === vendorId })))
  })
}

const mean = (rows: readonly Outcome[]) => rows.filter((o) => o.carriedOut).length / rows.length

/**
 * How much better than everyone else this vendor's proposals do; 0 is average. Same rules as in training: fewer than
 * IAC_MODEL.minRecord decided proposals count as average, and 20 (one kind of equipment) or 50 (overall) average
 * proposals are mixed in so short records stay close to 0.
 */
export function vendorRecord(vendorId: string, equip: Specialty, outcomes: readonly Outcome[]) {
  const mine = outcomes.filter((o) => o.vendorId === vendorId)
  const same = mine.filter((o) => o.equip === equip)
  const base = new Map([...new Set(mine.map((o) => o.equip))].map((e) => [e, mean(outcomes.filter((o) => o.equip === e))]))
  const above = (rows: readonly Outcome[], prior: number) =>
    rows.length < IAC_MODEL.minRecord ? 0 : rows.reduce((a, o) => a + Number(o.carriedOut) - base.get(o.equip)!, 0) / (rows.length + prior)
  return {
    equipRecord: above(same, 20),
    overallRecord: above(mine, 50),
    decided: same.length,
    carriedOut: same.filter((o) => o.carriedOut).length,
  }
}

/** The model's estimate, 0–1. Trained on US factories: good for ordering vendors, not a forecast for Taiwan. */
export function carryOutChance(equip: Specialty, employees: number, record: { equipRecord: number; overallRecord: number }): number {
  const m = IAC_MODEL
  const z =
    m.intercept +
    (m.equip[equip as Equip] ?? 0) +
    m.equipRecord * record.equipRecord +
    m.overallRecord * record.overallRecord +
    m.logEmployees * Math.log(employees > 0 ? employees : m.medianEmployees)
  return 1 / (1 + Math.exp(-z))
}
