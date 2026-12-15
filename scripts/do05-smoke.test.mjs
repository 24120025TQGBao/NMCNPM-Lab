import test from 'node:test'
import assert from 'node:assert/strict'
import { smoke } from './do05-smoke.mjs'

const fe = 'https://ui.example'
const be = 'https://api.example'
const cors = { 'Access-Control-Allow-Origin': fe }
function respond(url, options) {
  assert.equal(options.method, 'GET')
  assert.equal(options.redirect, 'error')
  if (url.startsWith(fe + '/')) {
    return new Response('<div id="root"></div><script></script>', {
      headers: { 'content-type': 'text/html' },
    })
  }
  assert.equal(options.headers.Origin, fe)
  const path = url.slice(be.length)
  const data = {
    '/api/health': { status: 'ok' },
    '/api/me': { error: { code: 'UNAUTHORIZED' } },
    '/api/dishes/categories': { data: [{ code: 'MON_NUOC', name: 'Món nước' }] },
    '/api/dishes?limit=1': { data: [{ id: 33 }] },
    '/api/dishes/33': { data: { id: 33 } },
    '/api/dishes/33/recipes': { data: [] },
    '/api/posts': { data: [] },
  }
  return Response.json(data[path], { headers: cors, status: path === '/api/me' ? 401 : 200 })
}

test('uses GET only and follows the returned dish ID', async () => {
  const rows = await smoke(fe, be, respond)
  assert.equal(rows.length, 10)
  assert.ok(rows.every(r => r.ok))
})

test('rejects nonlocal HTTP, paths and credentials before any request', async () => {
  for (const url of ['http://ui.example', fe + '/api', fe + '?x=y', 'https://a:b@ui.example']) {
    await assert.rejects(smoke(url, be, respond))
  }
})

test('reports CORS, missing counts, status and network errors without response content', async () => {
  const rows = await smoke(fe, be, (url, options) => {
    if (url.endsWith('/me')) return Response.json({}, { headers: cors })
    if (url.endsWith('/health')) return Response.json({ status: 'ok' })
    if (url.endsWith('/posts')) return Response.json({ data: [{ id: 1 }] }, { headers: cors })
    if (url.endsWith('/login')) throw Error('private text')
    return respond(url, options)
  })
  assert.deepEqual(rows.filter(r => !r.ok).map(r => r.reason),
    ['request or decoding failed', 'CORS', 'HTTP', 'unexpected response'])
  assert.ok(!JSON.stringify(rows).includes('private text'))
})
