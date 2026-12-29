import { describe, expect, it } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { STAGES } from '../core/constants/stages'
import { SPECIALTIES } from '../core/constants/equipment'
import { renderApp } from '../test/renderPage'
import { routes } from './routes'

const PHOTOS = import.meta.glob('../assets/photos/*.webp')

describe('節能改善流程、常見問題、依縣市找廠商', () => {
  it('每一種設備都有自己的照片', () => {
    for (const s of SPECIALTIES) expect(PHOTOS[`../assets/photos/${s === 'solar_pv' ? 'solar-day' : `equip-${s}`}.webp`], s).toBeTruthy()
  })

  it('流程頁列出全部 8 個階段', async () => {
    renderApp(routes, { url: '/how-it-works', companyId: null })
    const list = await screen.findByRole('region', { name: '八個階段' })
    for (const s of STAGES) expect(within(list).getByRole('heading', { name: s.label })).toBeTruthy()
  })

  it('常見問題按下後展開答案', async () => {
    renderApp(routes, { url: '/faq', companyId: null })
    const question = await screen.findByText('使用綠媒要付費嗎？')
    const item = question.closest('details')!
    expect(item.open).toBe(false)
    fireEvent.click(question.closest('summary')!)
    expect(item.open).toBe(true)
  })

  it('依縣市找廠商：換縣市後結果跟著換', async () => {
    renderApp(routes, { url: '/regions?city=台南市', companyId: null })
    const tainan = await screen.findByRole('region', { name: '服務台南市的廠商' })
    expect(await within(tainan).findByText('綠能節電工程股份有限公司')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: '工廠所在縣市' }), { target: { value: '台北市' } })
    expect(await screen.findByRole('region', { name: '服務台北市的廠商' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: '服務台南市的廠商' })).toBeNull()
  })

  it('廠商選單不列出其他廠商', async () => {
    renderApp(routes, { url: '/faq', companyId: 'v01' })
    fireEvent.click(await screen.findByRole('button', { name: '開啟選單' }))
    const menu = await screen.findByRole('navigation', { name: '手機選單' })
    expect(within(menu).queryByRole('link', { name: '廠商名錄', hidden: true })).toBeNull()
  })
})
