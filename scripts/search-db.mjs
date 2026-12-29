// Local search database: a SQLite file behind the dev server (`npm run dev`), using Node's built-in SQLite.
// /api/search-logs (searches) and /api/recommend-choices (who was recommended, who was picked and why):
// GET → newest 500 and the total · POST → save one · DELETE → clear all.
// Only the dev server has it. The published site is static and keeps searches in the browser.
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const SEARCH_DB_FILE = 'local-data/search.db'
const MAX_BODY = 16 * 1024
const SOURCES = ['home', 'vendor_directory', 'needs_board']

export async function openSearchDb(file) {
  const { DatabaseSync } = await import('node:sqlite')
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS search_logs (
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    company_id TEXT,
    role TEXT,
    source TEXT NOT NULL,
    query TEXT NOT NULL,
    filters TEXT NOT NULL,
    result_count INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS search_logs_at ON search_logs (at);
  CREATE TABLE IF NOT EXISTS recommend_choices (
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    case_id TEXT NOT NULL,
    factory_id TEXT NOT NULL,
    action TEXT NOT NULL,
    ranking TEXT NOT NULL,
    weights TEXT,
    shown TEXT NOT NULL,
    options TEXT NOT NULL,
    vendor_ids TEXT NOT NULL,
    reason TEXT,
    is_demo INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS recommend_choices_at ON recommend_choices (at);`)
  const addChoice = db.prepare('INSERT OR IGNORE INTO recommend_choices (id, at, case_id, factory_id, action, ranking, weights, shown, options, vendor_ids, reason, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const listChoices = db.prepare('SELECT * FROM recommend_choices ORDER BY at DESC LIMIT 500')
  const countChoices = db.prepare('SELECT COUNT(*) AS n FROM recommend_choices')
  const insert = db.prepare('INSERT OR IGNORE INTO search_logs (id, at, company_id, role, source, query, filters, result_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const list = db.prepare('SELECT * FROM search_logs ORDER BY at DESC LIMIT 500')
  const count = db.prepare('SELECT COUNT(*) AS n FROM search_logs')
  return {
    add: (l) => void insert.run(l.id, l.at, l.companyId, l.role, l.source, l.query, JSON.stringify(l.filters), l.resultCount),
    list: () =>
      list.all().map((r) => ({
        id: r.id,
        at: r.at,
        companyId: r.company_id,
        role: r.role,
        source: r.source,
        query: r.query,
        filters: JSON.parse(r.filters),
        resultCount: r.result_count,
      })),
    count: () => Number(count.get().n),
    clear: () => db.exec('DELETE FROM search_logs'),
    choices: {
      add: (c) => void addChoice.run(c.id, c.at, c.caseId, c.factoryId, c.action, c.ranking, c.weights && JSON.stringify(c.weights), JSON.stringify(c.shown), JSON.stringify(c.options), JSON.stringify(c.vendorIds), c.reason, Number(c.isDemo)),
      list: () =>
        listChoices.all().map((r) => ({
          id: r.id,
          at: r.at,
          caseId: r.case_id,
          factoryId: r.factory_id,
          action: r.action,
          ranking: r.ranking,
          weights: r.weights && JSON.parse(r.weights),
          shown: JSON.parse(r.shown),
          options: JSON.parse(r.options),
          vendorIds: JSON.parse(r.vendor_ids),
          reason: r.reason,
          isDemo: r.is_demo === 1,
        })),
      count: () => Number(countChoices.get().n),
      clear: () => db.exec('DELETE FROM recommend_choices'),
    },
    close: () => db.close(),
  }
}

const isText = (v, max) => typeof v === 'string' && v.length <= max
const isTextOrNull = (v, max) => v === null || isText(v, max)

/** True when the body is a complete SearchLog (src/core/types.ts). */
export function isSearchLog(l) {
  return (
    !!l && typeof l === 'object' &&
    isText(l.id, 80) && l.id.length > 0 &&
    isText(l.at, 40) && !Number.isNaN(Date.parse(l.at)) &&
    isTextOrNull(l.companyId, 80) &&
    isTextOrNull(l.role, 20) &&
    SOURCES.includes(l.source) &&
    isText(l.query, 200) &&
    !!l.filters && typeof l.filters === 'object' && !Array.isArray(l.filters) &&
    Object.values(l.filters).every((v) => Array.isArray(v) && v.every((x) => isText(x, 80))) &&
    Number.isInteger(l.resultCount) && l.resultCount >= 0
  )
}

const FACTORS = ['scale', 'track', 'specialty', 'rating', 'distance']
const isFactors = (f) => !!f && typeof f === 'object' && Object.keys(f).length === FACTORS.length && FACTORS.every((k) => Number.isFinite(f[k]))
const isIds = (v) => Array.isArray(v) && v.length <= 20 && v.every((x) => isText(x, 80) && x.length > 0)

/** True when the body is a complete RecommendChoice (src/core/types.ts). */
export function isRecommendChoice(c) {
  return (
    !!c && typeof c === 'object' &&
    isText(c.id, 80) && c.id.length > 0 &&
    isText(c.at, 40) && !Number.isNaN(Date.parse(c.at)) &&
    isText(c.caseId, 80) && isText(c.factoryId, 80) &&
    ['fits', 'unfit', 'undo', 'invite', 'select'].includes(c.action) &&
    ['model', 'weights'].includes(c.ranking) &&
    (c.weights === null || isFactors(c.weights)) &&
    Array.isArray(c.shown) && c.shown.length <= 20 &&
    c.shown.every((s) => !!s && isText(s.vendorId, 80) && Number.isInteger(s.rank) && Number.isFinite(s.score) && (s.modelScore === null || Number.isFinite(s.modelScore)) && isFactors(s.factors)) &&
    isIds(c.options) && isIds(c.vendorIds) && c.vendorIds.length > 0 &&
    (c.reason === null || [...FACTORS, 'price', 'other'].includes(c.reason)) &&
    typeof c.isDemo === 'boolean'
  )
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

/** Connect-style handler. Other websites open in the same browser may not read or write it. */
export function searchDbHandler(db) {
  const routes = {
    '/api/search-logs': { table: db, key: 'logs', valid: isSearchLog },
    '/api/recommend-choices': { table: db.choices, key: 'choices', valid: isRecommendChoice },
  }
  return async (req, res, next) => {
    const path = (req.url ?? '').split('?')[0]
    if (!Object.hasOwn(routes, path)) return next()
    const { table, key, valid } = routes[path]
    const { origin, host } = req.headers
    if (origin && origin !== `http://${host}`) return send(res, 403, { error: 'forbidden' })
    try {
      if (req.method === 'GET') return send(res, 200, { [key]: table.list(), total: table.count(), file: SEARCH_DB_FILE })
      if (req.method === 'DELETE') {
        table.clear()
        return send(res, 200, { ok: true })
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' })
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > MAX_BODY) return send(res, 413, { error: 'too large' })
      }
      let row
      try {
        row = JSON.parse(raw)
      } catch {
        return send(res, 400, { error: 'invalid json' })
      }
      if (!valid(row)) return send(res, 400, { error: 'invalid row' })
      table.add(row)
      return send(res, 201, { ok: true })
    } catch (e) {
      console.error('[search-db]', e)
      return send(res, 500, { error: 'database error' })
    }
  }
}

/** Vite plugin: dev server only, never part of the build. */
export function searchDbPlugin() {
  return {
    name: 'greenmatch-search-db',
    apply: 'serve',
    async configureServer(server) {
      const db = await openSearchDb(resolve(server.config.root, SEARCH_DB_FILE))
      server.httpServer?.once('close', () => db.close())
      server.middlewares.use(searchDbHandler(db))
    },
  }
}
