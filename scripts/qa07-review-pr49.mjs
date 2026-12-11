// Owner recheck: approved 15-dish sample, independent arithmetic from public recipe rows.
// GET only. Unknown provenance/license is informational, not a rejection gate.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { calculateExpected, compareActual } from './qa07-oracle.mjs'
const source = process.env.QA_SOURCE_ROOT, [output] = process.argv.slice(2)
if (!source || !process.env.QA_ENV_FILE || !output) throw Error('QA_SOURCE_ROOT, QA_ENV_FILE and output.json required')
const require = createRequire(path.join(source, 'backend/package.json'))
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const fixture = JSON.parse(readFileSync(path.join(source, 'backend/tests/fixtures/sprint3-qa07-minimal.json'), 'utf8'))
const base = new URL(process.env.SUPABASE_URL)
if (base.hostname !== `${fixture.project_ref}.supabase.co`) throw Error('Wrong project')
// Default retains the original owner pin; later accepted integration heads can
// be checked by explicitly supplying their SHA without relaxing the dirty check.
const fixed = execFileSync('git', ['rev-parse', '--verify', `${process.env.QA_EXPECTED_SOURCE_SHA || '09928d5'}^{commit}`], { cwd: source, encoding: 'utf8' }).trim()
if (execFileSync('git', ['diff', fixed, '--', 'backend/src', 'backend/tests/fixtures/sprint3-qa07-minimal.json'], { cwd: source, encoding: 'utf8' }).length) throw Error('Backend/fixture differs from fixed source')
const url = new URL('/rest/v1/ct_nguyen_lieu', base)
url.searchParams.set('select', 'ma_ct,ma_nl,vai_tro_nl')
url.searchParams.set('ma_ct', `in.(${fixture.oracle.map(c => c.ma_ct).join(',')})`)
url.searchParams.set('order', 'ma_ct.asc,ma_nl.asc')
const key = process.env.SUPABASE_ANON_KEY
const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' }, signal: AbortSignal.timeout(30000) })
if (!response.ok) throw Error(`Public recipe input GET failed: HTTP ${response.status}`)
const rows = await response.json()
if (Number(response.headers.get('content-range')?.split('/')[1]) !== rows.length) throw Error('Incomplete recipe input read')
const { createApp } = await import(pathToFileURL(path.join(source, 'backend/src/app.js')))
const app = require('express')()
app.use((req, res, next) => req.method === 'GET' ? next() : res.sendStatus(405))
app.use(createApp())
const result = await require('supertest')(app).get('/api/dishes/match').query({ ingredients: fixture.selected_ingredient_ids.join(','), pantry: 'false' }).timeout({ response: 30000, deadline: 35000 })
const cases = fixture.oracle.map(sample => {
  const ingredients = rows.filter(r => r.ma_ct === sample.ma_ct).map(r => ({ id: r.ma_nl, role: r.vai_tro_nl }))
  try {
    const expected = calculateExpected({ ingredients, selectedIds: fixture.selected_ingredient_ids, pantry: false })
    const percent = Math.round(expected.matchRatio * 10000) / 100
    const fixtureErrors = []
    if (percent !== sample.match_percent) fixtureErrors.push('Stored oracle percentage differs from independent recipe arithmetic')
    if (JSON.stringify(expected.missingIds) !== JSON.stringify([...sample.missing_ids].sort((a,b) => a-b))) fixtureErrors.push('Stored oracle missing IDs differ from recipe inputs')
    if (sample.missing_count !== expected.missingIds.length) fixtureErrors.push('Stored oracle missing count differs from recipe inputs')
    const actual = result.body.data?.find(r => r.id === sample.ma_mon)
    const errors = [...fixtureErrors, ...compareActual(expected, actual)]
    if (actual?.recipe_id !== sample.ma_ct) errors.push('Selected recipe differs from reviewed sample')
    return { dishId: sample.ma_mon, recipeId: sample.ma_ct, ingredients, totalWeight: expected.totalWeight, haveWeight: expected.haveWeight, expectedPercent: percent, expectedMissingIds: expected.missingIds, actualPercent: actual ? Math.round(actual.match_ratio * 10000) / 100 : null, actualMissingIds: actual?.missing?.map(x => x.id).sort((a,b) => a-b), errors, status: result.status === 200 && !errors.length ? 'PASS' : 'FAIL' }
  } catch (error) { return { dishId: sample.ma_mon, recipeId: sample.ma_ct, status: 'BLOCKED_INPUT', reason: error.message } }
})
const report = { checkedAt: new Date().toISOString(), fixedSource: fixed, scope: '15 real reviewed dishes; public recipe inputs and local fixed backend + hosted GET match; no mutations', policy: 'PO 10/12: unknown license may be NULL; not a QA failure or DA07/import acceptance', projectRef: fixture.project_ref, selectedIds: fixture.selected_ingredient_ids, pantry: false, inputRowCount: rows.length, httpStatus: result.status, cases }
report.summary = Object.fromEntries([...new Set(cases.map(c => c.status))].map(s => [s, cases.filter(c => c.status === s).length]))
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report.summary))
if (cases.some(c => c.status !== 'PASS')) process.exitCode = 1
