// @vitest-environment node
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isRecommendChoice, isSearchLog, openSearchDb, searchDbHandler } from './search-db.mjs'

const log = { id: 's1', at: '2026-12-26T06:00:00.000Z', companyId: 'f01', role: 'factory', source: 'home', query: "空壓機'; DROP TABLE search_logs;--", filters: { city: ['台南市'] }, resultCount: 2 }

let dir, file, db, server, url
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gm-search-'))
  file = join(dir, 'nested', 'search.db')
  db = await openSearchDb(file)
  const handler = searchDbHandler(db)
  server = createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${server.address().port}/api/search-logs`
})
afterEach(async () => {
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(dir, { recursive: true, force: true })
})
const post = (body, headers = {}) => fetch(url, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })

describe('local search database', () => {
  it('saves a search once, reads it back unchanged and keeps it after reopening', async () => {
    expect((await post(log)).status).toBe(201)
    expect((await post(log)).status).toBe(201)
    expect(await (await fetch(url)).json()).toMatchObject({ total: 1, logs: [log] })
    const again = await openSearchDb(file)
    expect(again.list()).toEqual([log])
    again.close()
  })

  it('clears everything on DELETE', async () => {
    await post(log)
    expect((await fetch(url, { method: 'DELETE' })).status).toBe(200)
    expect(db.count()).toBe(0)
  })

  it('rejects bad bodies, other origins and other methods', async () => {
    expect((await post('not json')).status).toBe(400)
    expect((await post({ ...log, source: 'elsewhere' })).status).toBe(400)
    expect((await post(log, { Origin: 'https://example.com' })).status).toBe(403)
    expect((await post('x'.repeat(20_000))).status).toBe(413)
    expect((await fetch(url, { method: 'PUT' })).status).toBe(405)
    expect(db.count()).toBe(0)
  })

  it('keeps recommendation choices apart from searches', async () => {
    const f = (v) => ({ scale: v, track: v, specialty: v, rating: v, distance: v })
    const choice = {
      id: 'ch1', at: '2026-12-30T06:00:00.000Z', caseId: 'c1', factoryId: 'f1', action: 'select', ranking: 'model', weights: f(0.2),
      shown: [{ vendorId: 'v1', rank: 1, score: 80.5, modelScore: 54, factors: f(0.8) }], options: ['v1', 'v2'], vendorIds: ['v2'], reason: 'price', isDemo: false,
    }
    const at = url.replace('search-logs', 'recommend-choices')
    const send = (body) => fetch(at, { method: 'POST', body: JSON.stringify(body) })
    await post(log)
    expect((await send(choice)).status).toBe(201)
    expect(await (await fetch(at)).json()).toMatchObject({ total: 1, choices: [choice] })
    for (const bad of [{ ...choice, reason: 'x' }, { ...choice, vendorIds: [] }, { ...choice, weights: { scale: 1 } }, { ...choice, isDemo: 1 }, log]) {
      expect(isRecommendChoice(bad)).toBe(false)
      expect((await send(bad)).status).toBe(400)
    }
    expect((await fetch(at, { method: 'DELETE' })).status).toBe(200)
    expect([db.choices.count(), db.count()]).toEqual([0, 1])
  })

  it('checks every field of a log', () => {
    expect(isSearchLog(log)).toBe(true)
    expect(isSearchLog({ ...log, filters: { city: 'x' } })).toBe(false)
    expect(isSearchLog({ ...log, resultCount: -1 })).toBe(false)
    expect(isSearchLog(null)).toBe(false)
  })
})
