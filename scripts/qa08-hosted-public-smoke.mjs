// API GET-only against local source and the configured Supabase project.
// No shared fixture writes, credentials or returned row contents are logged.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const source = process.env.QA_SOURCE_ROOT || fileURLToPath(new URL('..', import.meta.url))
const [output] = process.argv.slice(2)
if (!process.env.QA_ENV_FILE || !output) throw Error('QA_ENV_FILE and output.json required')
const require = createRequire(path.join(source, 'backend/package.json'))
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const request = require('supertest'), express = require('express')
const counts = ['like_count', 'comment_count', 'share_count']
const validCounts = p => counts.every(k => Number.isInteger(p?.[k]) && p[k] >= 0)
  && !Object.hasOwn(p, 'dislike_count')
const diagnostics = new Set(), oldError = console.error
console.error = (...args) => {
  for (const value of args) if (value && typeof value === 'object' && /^[A-Z0-9]{5,12}$/.test(value.code || '')) diagnostics.add(value.code)
}
const results = []
try {
  const { createApp } = await import(pathToFileURL(path.join(source, 'backend/src/app.js')))
  const app = express()
  app.use((req, res, next) => req.method === 'GET' ? next() : res.sendStatus(405))
  app.use(createApp())
  async function check(id, url, expected, { verify, token } = {}) {
    diagnostics.clear()
    try {
      let call = request(app).get(url).timeout({ response: 25000, deadline: 30000 })
      if (token) call = call.set('Authorization', token)
      const response = await call
      const shape = response.status === expected && (!verify || verify(response.body, response.headers))
      const posts = id === 'public-feed-counts' ? response.body.data : id === 'public-detail-counts' ? [response.body.data] : null
      const missingCountFields = Array.isArray(posts) ? [...new Set(posts.flatMap(p => counts.filter(k => !Number.isInteger(p?.[k]) || p[k] < 0)))] : undefined
      results.push({ id, url, expected, httpStatus: response.status, missingCountFields,
        status: shape ? 'PASS' : response.status >= 500 && diagnostics.size ? 'BLOCKED_SCHEMA' : 'FAIL',
        errorCode: response.body.error?.code, databaseDiagnosticCodes: [...diagnostics] })
      return response
    } catch {
      results.push({ id, url, expected, status: 'BLOCKED_NETWORK' })
      return null
    }
  }
  await check('allergy-group-options', '/api/allergy-groups', 200, { verify: b => Array.isArray(b.data) })
  await check('guest-profile', '/api/me/profile', 401)
  await check('guest-allergies', '/api/me/allergies', 401)
  const feed = await check('public-feed-counts', '/api/posts?page=1&limit=2', 200, {
    verify: b => Array.isArray(b.data) && b.data.length > 0 && b.data.every(validCounts),
  })
  const postId = feed?.body?.data?.find(p => Number.isSafeInteger(p.id) && p.id > 0)?.id
  if (postId) {
    await check('public-detail-counts', `/api/posts/${postId}`, 200, {
      verify: (b, h) => validCounts(b.data) && /private/.test(h['cache-control'] || '') && /no-store/.test(h['cache-control'] || ''),
    })
    await check('detail-invalid-token', `/api/posts/${postId}`, 401, { token: 'Bearer qa.invalid.token' })
    await check('public-comments-parent', `/api/posts/${postId}/comments?page=1&limit=2`, 200, {
      verify: b => Array.isArray(b.data) && Number.isInteger(b.meta?.total) && b.data.every(c => Object.hasOwn(c, 'parent_id')),
    })
  } else results.push({ id: 'post-detail-and-comments', status: 'BLOCKED_FIXTURE', reason: 'No public post ID; no shared fixture created' })
  await check('catalog-invalid-group', '/api/dishes?limit=1&allergy_group_ids=0', 400)
  await check('catalog-invalid-token', '/api/dishes?limit=1', 401, { token: 'Bearer qa.invalid.token' })
} finally { console.error = oldError }
const report = {
  checkedAt: new Date().toISOString(),
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(),
  sourceHasChanges: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: source, encoding: 'utf8' }).trim()),
  scope: 'Public GET-only local backend with real Supabase; no mutations or authenticated acceptance',
  requiredCounts: counts,
  results,
}
report.summary = Object.fromEntries([...new Set(results.map(r => r.status))].map(s => [s, results.filter(r => r.status === s).length]))
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report.summary))
if (results.some(r => r.status !== 'PASS')) process.exitCode = 1
