import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { fixtureData } from '../../../test/fixtures'
import { renderPage } from '../../../test/renderPage'
import type { RecommendChoice } from '../../../core/types'
import MatchResult from './MatchResult'

describe('MatchResult', () => {
  it('shows two recommendations and invites them to a survey', async () => {
    const { store } = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    expect(await screen.findByText(/推薦分數 = Σ/)).toBeTruthy()
    expect(screen.getAllByText(/^推薦第 \d 名$/).length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: /邀請這 2 家場勘/ }))
    fireEvent.click(await screen.findByRole('button', { name: '邀請場勘' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/cases/c08'))
    const c = (await store.get('cases', 'c08'))!
    expect(c.stage).toBe('survey')
    expect(c.shortlist.length).toBe(2)
    expect((await store.get('needs', c.needId))!.status).toBe('matched')
  })

  it('is read-only past the assess stage', async () => {
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c04/match', companyId: 'f04' })
    expect(await screen.findByText(/當時平台的推薦結果/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /邀請這/ })).toBeNull()
  })

  it('shows matched subsidies summary bar, vendor subsidy badge, same-industry highlight, and opens subsidy dialog with collapsed other schemes', async () => {
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c01/match', companyId: 'f01' })
    expect(await screen.findByText(/可能適用 \d+ 項補助/)).toBeTruthy()
    expect(screen.getAllByText(/12–43 萬/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('可協助申請補助').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/同業實績：金屬加工/).length).toBeGreaterThan(0)
    expect(screen.getByText(/同業案例：鋼鐵加工廠空壓系統整合/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '看明細' }))
    expect(await screen.findByText(/其他方案（/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: '規則與來源' })[0])
    expect(await screen.findByText('資格條件')).toBeTruthy()
  })

  it('orders by the model by default, keeps the survey weights for ties and explains the main-equipment rule', async () => {
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    expect((await screen.findAllByText(/規模適配（權重 31.25%）/)).length).toBe(2)
    expect(screen.getByText(/會做需求中第一項設備的廠商優先/)).toBeTruthy()
    expect(screen.getAllByText('模型分數').length).toBe(2)
    expect(screen.getByText(/不是台灣工廠的成交預測/)).toBeTruthy()
    expect(screen.getByRole('button', { name: '訓練模型' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('handles an empty store', async () => {
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', data: {} })
    expect(await screen.findByText('找不到這個案件')).toBeTruthy()
  })

  it('recalculates vendor rankings when opening collapsed preference panel and switching weight presets', async () => {
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    fireEvent.click(await screen.findByText(/媒合偏好切換與推薦分數說明/))
    fireEvent.click(screen.getByRole('button', { name: '距離最近' }))
    expect(await screen.findByText('已依調整後的權重即時重算推薦排序。')).toBeTruthy()
    expect(screen.getAllByText(/距離（權重 45%）/).length).toBe(2)
    expect(screen.getAllByText('推薦分數').length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: '改回訓練模型' }))
    expect(screen.queryByText('已依調整後的權重即時重算推薦排序。')).toBeNull()
    expect(screen.getAllByText('模型分數').length).toBe(2)
  })

  it('saves a custom ranking on request and can go back to the survey weights or the model afterwards', async () => {
    const { store } = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    const savedWeight = async () => (await store.get('cases', 'c08'))!.recommendations[0].factors.distance.w
    fireEvent.click(await screen.findByText(/媒合偏好切換與推薦分數說明/))
    fireEvent.click(screen.getByRole('button', { name: '距離最近' }))
    fireEvent.click(await screen.findByRole('button', { name: '套用此排序並儲存' }))
    await waitFor(async () => expect(await savedWeight()).toBeCloseTo(0.45, 6))

    fireEvent.click(await screen.findByRole('button', { name: '問卷權重' }))
    expect(screen.getAllByText(/距離（權重 12.5%）/).length).toBe(2)
    fireEvent.click(await screen.findByRole('button', { name: '套用此排序並儲存' }))
    await waitFor(async () => expect(await savedWeight()).toBeCloseTo(0.125, 6))
    expect((await store.get('cases', 'c08'))!.recommendations[0].model).toBeNull()

    fireEvent.click(await screen.findByRole('button', { name: '改回訓練模型' }))
    fireEvent.click(await screen.findByRole('button', { name: '套用此排序並儲存' }))
    await waitFor(async () => expect((await store.get('cases', 'c08'))!.recommendations[0].model).toBeTruthy())
  })

  it('replaces default results saved before the model existed, but never a ranking the factory chose', async () => {
    const old = (chosen: boolean) => {
      const data = fixtureData()
      data.cases = data.cases!.map((c) => (c.id === 'c08' ? { ...c, recommendations: c.recommendations.map(({ model: _m, ...r }) => (chosen ? { ...r, model: null } : r)) } : c))
      return data
    }
    const first = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12', data: old(false) })
    await waitFor(async () => expect((await first.store.get('cases', 'c08'))!.recommendations[0].model).toBeTruthy())
    first.unmount()
    const second = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12', data: old(true) })
    expect((await screen.findAllByText('推薦分數')).length).toBe(2)
    expect((await second.store.get('cases', 'c08'))!.recommendations[0].model).toBeNull()
  })

  it('swaps a vendor on 「不適合」, remembers the reason, and takes it back on 復原', async () => {
    const { store } = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    const saved = async () => (await store.get('cases', 'c08'))!.recommendations
    expect((await screen.findAllByRole('button', { name: '不適合' })).length).toBe(2)
    const before = await saved()
    fireEvent.click(screen.getAllByRole('button', { name: '不適合' })[0])
    fireEvent.click(screen.getByRole('button', { name: '距離太遠' }))
    expect(await screen.findByText('已依你的回饋調整')).toBeTruthy()
    expect(screen.getByText('13% → 30%')).toBeTruthy()
    expect(await store.get('recommendFeedback', `c08-${before[0].vendorId}`)).toMatchObject({ factoryId: 'f12', fits: false, reason: 'distance' })
    await waitFor(async () => expect((await saved())[0].factors.distance.w).toBeCloseTo(0.3, 6))
    fireEvent.click(await screen.findByRole('button', { name: /^復原/ }))
    // Scores may differ from the seed's, which were computed before the platform cases existed.
    const key = (recs: typeof before) => recs.map((r) => [r.vendorId, r.factors.distance.w])
    await waitFor(async () => expect(key(await saved())).toEqual(key(before)))
    expect(await store.get('recommendFeedback', `c08-${before[0].vendorId}`)).toBeNull()
  })

  it('records who was shown, who was turned down or invited and why, without changing the ranking', async () => {
    const { store } = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    let saved: readonly RecommendChoice[] = []
    store.subscribe('recommendChoices', (docs) => (saved = docs))
    const rows = () => [...saved].sort((a, b) => a.at.localeCompare(b.at))
    await screen.findAllByRole('button', { name: '不適合' })
    const before = (await store.get('cases', 'c08'))!.recommendations
    fireEvent.click(screen.getAllByRole('button', { name: '不適合' })[0])
    fireEvent.click(screen.getByRole('button', { name: '其他原因' }))
    await waitFor(() => expect(rows().length).toBe(1))
    const shownBefore = before.map((r) => r.vendorId)
    expect(rows()[0]).toMatchObject({ caseId: 'c08', factoryId: 'f12', action: 'unfit', reason: 'other', ranking: 'model', vendorIds: [shownBefore[0]], options: shownBefore })
    expect(rows()[0].shown.map((s) => [s.vendorId, s.rank])).toEqual(before.map((r) => [r.vendorId, r.rank]))

    const after = (await store.get('cases', 'c08'))!.recommendations.map((r) => r.vendorId)
    expect(after).not.toEqual(shownBefore)
    fireEvent.click(screen.getByRole('button', { name: /邀請這 2 家場勘/ }))
    fireEvent.click(await screen.findByRole('button', { name: '邀請場勘' }))
    await waitFor(() => expect(rows().length).toBe(2))
    expect(rows().find((r) => r.action === 'invite')).toMatchObject({ vendorIds: after, reason: null })
  })

  it('「適合」 toggles, and the buttons are gone once the case has moved on', async () => {
    const first = renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c08/match', companyId: 'f12' })
    fireEvent.click((await screen.findAllByRole('button', { name: '適合' }))[0])
    await waitFor(() => expect(screen.getAllByRole('button', { name: '適合' })[0].getAttribute('aria-pressed')).toBe('true'))
    await waitFor(() => expect(screen.getAllByRole('button', { name: '適合' })[0].hasAttribute('disabled')).toBe(false))
    fireEvent.click(screen.getAllByRole('button', { name: '適合' })[0])
    await waitFor(() => expect(screen.queryByText('已依你的回饋調整')).toBeNull())
    first.unmount()
    renderPage(<MatchResult />, { path: '/cases/:id/match', url: '/cases/c04/match', companyId: 'f04' })
    await screen.findByText(/當時平台的推薦結果/)
    expect(screen.queryByRole('button', { name: '適合' })).toBeNull()
  })
})
