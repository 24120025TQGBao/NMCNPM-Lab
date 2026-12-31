// Broader public GET regression. Observe Supabase diagnostic codes without
// altering responses, credentials, rows or database state.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const source = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(new URL('../backend/package.json', import.meta.url))
const [output] = process.argv.slice(2)
if (!output || !process.env.QA_ENV_FILE) throw Error('QA_ENV_FILE and output.json required')
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const fixture = JSON.parse(readFileSync(new URL('../backend/tests/fixtures/sprint3-qa07-minimal.json', import.meta.url), 'utf8'))
const dbHost = new URL(process.env.SUPABASE_URL).hostname
if (dbHost !== `${fixture.project_ref}.supabase.co`) throw Error('Wrong Supabase project')
const originalFetch = globalThis.fetch, originalError = console.error
let diagnostics = []
globalThis.fetch = async (input, options) => {
  const response = await originalFetch(input, options)
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  if (url.hostname === dbHost && response.status >= 400) {
    const data = await response.clone().json().catch(() => null)
    if (/^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(data?.code || '')) diagnostics.push({ path: url.pathname, httpStatus: response.status, code: data.code })
  }
  return response
}
console.error = () => {}
const results = []
try {
  const { createApp } = await import('../backend/src/app.js')
  const app = require('express')()
  app.use((req, res, next) => req.method === 'GET' ? next() : res.sendStatus(405))
  app.use(createApp())
  const request = require('supertest')
  async function check(id, url, expected = 200, verify) {
    diagnostics = []
    const started = Date.now()
    try {
      const response = await request(app).get(url).timeout({ response: 25000, deadline: 30000 })
      const shape = response.status === expected && (!verify || verify(response.body))
      const rows = Array.isArray(response.body.data) ? response.body.data.length : undefined
      results.push({ id, url, expected, elapsedMs: Date.now() - started, httpStatus: response.status, returnedRows: rows, errorCode: response.body.error?.code,
        status: shape ? 'PASS' : response.status >= 500 && diagnostics.length ? 'BLOCKED_DB' : 'FAIL_REVIEW', databaseDiagnostics: diagnostics })
      return response.body
    } catch (error) { results.push({ id, url, expected, elapsedMs: Date.now() - started, status: error.timeout ? 'BLOCKED_TIMEOUT' : 'BLOCKED_NETWORK', timeoutMs: error.timeout, transportCode: error.code, databaseDiagnostics: diagnostics }); return null }
  }
  const list = b => Array.isArray(b.data)
  const assessedList = b => list(b) && b.data.every(row => typeof row.is_incomplete === 'boolean' && Array.isArray(row.unknown_allergy_ingredient_ids) && Array.isArray(row.unknown_allergy_ingredients))
  const groups = await check('allergy-group-options', '/api/allergy-groups', 200, list)
  await check('guest-account', '/api/me', 401)
  await check('guest-admin', '/api/admin/reports', 401)
  await check('suggestions-public', '/api/suggestions?limit=3', 200, list)
  await check('catalog-public', '/api/dishes?limit=3', 200, list)
  await check('catalog-search-public', '/api/dishes/search?q=ga&limit=3', 200, list)
  await check('ingredient-search', '/api/ingredients?search=tom&limit=3', 200, list)
  const selected = fixture.selected_ingredient_ids.join(',')
  await check('suggest-next', '/api/ingredients/suggest-next?ingredients=' + selected + '&pantry=false', 200, list)
  await check('match-public', '/api/dishes/match?ingredients=' + selected + '&pantry=false', 200, list)
  await check('dish-detail', `/api/dishes/${fixture.oracle[0].ma_mon}`, 200, b => b.data && typeof b.data === 'object')
  await check('dish-recipes', `/api/dishes/${fixture.oracle[0].ma_mon}/recipes`, 200, list)
  await check('recipe-detail', `/api/recipes/${fixture.oracle[0].ma_ct}`, 200, b => b.data && typeof b.data === 'object')
  const groupId = groups?.data?.find(g => Number.isSafeInteger(g.id) && g.id > 0)?.id
  if (groupId) {
    await check('suggestions-allergy-assessment', `/api/suggestions?limit=3&allergy_group_ids=${groupId}`, 200, assessedList)
    await check('catalog-allergy-assessment', `/api/dishes?limit=3&allergy_group_ids=${groupId}`, 200, assessedList)
    await check('search-allergy-assessment', `/api/dishes/search?q=ga&limit=3&allergy_group_ids=${groupId}`, 200, assessedList)
    await check('match-allergy-assessment', `/api/dishes/match?ingredients=${selected}&pantry=false&allergy_group_ids=${groupId}`, 200, assessedList)
  } else results.push({ id: 'allergy-assessment-fixture', status: 'BLOCKED_FIXTURE', reason: 'No shared allergy group fixture; no row created' })
} finally { globalThis.fetch = originalFetch; console.error = originalError }
const report = { checkedAt: new Date().toISOString(), sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(), scope: 'Read-only public GET backend + real hosted Supabase; diagnostic observation only; no user data or secrets logged', results }
report.summary = Object.fromEntries([...new Set(results.map(r => r.status))].map(s => [s, results.filter(r => r.status === s).length]))
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report.summary))
if (results.some(r => r.status !== 'PASS')) process.exitCode = 1
