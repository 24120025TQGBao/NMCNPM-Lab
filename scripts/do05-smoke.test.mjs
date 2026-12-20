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
    '/api/dishes/33/recipes': { data: [{ id: 47 }] },
    '/api/recipes/47': { data: { id: 47, dish_id: 33, ingredients: [] } },
    '/api/posts': { data: [{ id: 12, like_count: 0, comment_count: 0, share_count: 0 }] },
    '/api/posts/12/comments': { data: [] },
  }
  return Response.json(data[path], { headers: cors, status: path === '/api/me' ? 401 : 200 })
}

test('uses GET only and follows the returned dish ID', async () => {
  const rows = await smoke(fe, be, respond)
  assert.equal(rows.length, 12)
  assert.ok(rows.every(r => r.ok))
})

test('like-only feed still requires all three public counters', async () => {
  for (const missing of ['like_count', 'comment_count', 'share_count']) {
    const post = { id: 12, like_count: 0, comment_count: 0, share_count: 0 }
    delete post[missing]
    const rows = await smoke(fe, be, (url, options) => url.endsWith('/posts')
      ? Response.json({ data: [post] }, { headers: cors }) : respond(url, options))
    assert.deepEqual(rows.filter(r => !r.ok).map(r => r.path), ['/api/posts'])
  }
})

test('restaurant smoke checks public coordinates, dish and price consistency', async () => {
  for (const price of [52000, 54000]) {
    const rows = await smoke(fe, be, (url, options) => {
      const venue = { id: 7, status: 'ACTIVE', location: { lat: 10.78, lng: 106.69 }, price: 52000,
        rating: { average: null, count: 0 } }
      if (url.endsWith('/7/reviews?limit=1')) {
        return Response.json({ data: [], meta: { total: 0 }, summary: { ...venue.rating,
          distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } } }, { headers: cors })
      }
      if (url === be + '/api/restaurants?dish_id=39&limit=1') {
        return Response.json({ data: [venue], meta: { total: 1 } }, { headers: cors })
      }
      if (url === be + '/api/restaurants/7') {
        return Response.json({ data: { ...venue, menu: [{ dish: { id: 39 }, price }] } }, { headers: cors })
      }
      return respond(url, options)
    }, 39)
    assert.equal(rows.length, 15)
    assert.equal(rows.filter(r => r.ok).length, price === 52000 ? 15 : 14)
  }
})

test('checks list, detail, scored count and histogram independently of review total', async () => {
  for (const fault of ['none', 'list', 'detail', 'distribution', 'average', 'total']) {
    const rows = await smoke(fe, be, (url, options) => {
      const average = fault === 'average' ? 4.5 : 4.3
      const rating = { average, count: 3 }
      const venue = { id: 7, status: 'ACTIVE', location: { lat: 0, lng: 106 }, price: 52000, rating }
      if (url.endsWith('/7/reviews?limit=1')) {
        return Response.json({ data: [{ id: 1, rating: null }], meta: { total: fault === 'total' ? 2 : 4 },
          summary: { ...rating, distribution: { 1: 0, 2: 0, 3: 0, 4: 2, 5: fault === 'distribution' ? 0 : 1 } },
        }, { headers: cors })
      }
      if (url.includes('/restaurants?')) {
        if (fault === 'list') venue.rating.count = 4
        return Response.json({ data: [venue], meta: { total: 1 } }, { headers: cors })
      }
      if (url.endsWith('/restaurants/7')) {
        if (fault === 'detail') venue.rating.count = 4
        return Response.json({ data: { ...venue, menu: [{ dish: { id: 39 }, price: 52000 }] } }, { headers: cors })
      }
      return respond(url, options)
    }, 39)
    assert.equal(rows.length, 15)
    assert.equal(rows.every(r => r.ok), fault === 'none', fault)
  }
})

test('rejects invalid dish IDs and fails an empty restaurant fixture', async () => {
  await assert.rejects(smoke(fe, be, respond, 0))
  const rows = await smoke(fe, be, (url, options) =>
    url.includes('/restaurants?') ? Response.json({ data: [] }, { headers: cors }) : respond(url, options), 39)
  assert.equal(rows.at(-1).ok, false)
  assert.equal(rows.at(-1).reason, 'unexpected response')
})

test('requires the recipe to belong to the selected dish and checks public comments', async () => {
  const rows = await smoke(fe, be, (url, options) => {
    if (url.endsWith('/recipes/47')) {
      return Response.json({ data: { id: 47, dish_id: 99, ingredients: [] } }, { headers: cors })
    }
    if (url.endsWith('/comments')) return Response.json({}, { status: 500, headers: cors })
    return respond(url, options)
  })
  assert.deepEqual(rows.filter(r => !r.ok).map(r => r.path),
    ['/api/recipes/47', '/api/posts/12/comments'])
})

test('empty fixtures cannot silently skip the detail checks and pass', async () => {
  const rows = await smoke(fe, be, (url, options) =>
    url.endsWith('/recipes') || url.endsWith('/posts')
      ? Response.json({ data: [] }, { headers: cors }) : respond(url, options))
  assert.equal(rows.filter(row => !row.ok).length, 2)
  assert.equal(rows.length, 10)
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
