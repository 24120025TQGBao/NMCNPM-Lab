import { pathToFileURL } from 'node:url'

function origin(value) {
  const u = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  if ((u.protocol !== 'https:' && !(local && u.protocol === 'http:')) ||
      u.username || u.password || u.pathname !== '/' || u.search || u.hash) {
    throw new Error('Expected a bare HTTPS origin or loopback URL')
  }
  return u.origin
}

const hasId = row => Number.isSafeInteger(row?.id) && row.id > 0

function reviewsMatch(body, rating) {
  const { data, meta, summary } = body
  if (!Number.isSafeInteger(meta?.total) || meta.total < 0 ||
      !Array.isArray(data) || data.length !== Math.min(1, meta.total) ||
      !Number.isSafeInteger(summary?.count) || summary.count < 0 || summary.count > meta.total ||
      rating?.count !== summary.count || rating.average !== summary.average) return false
  // Public legacy reviews may have no score. Pagination still counts them.
  const bins = [1, 2, 3, 4, 5].map(star => summary.distribution?.[star])
  if (!bins.every(n => Number.isSafeInteger(n) && n >= 0) ||
      bins.reduce((sum, n) => sum + n, 0) !== summary.count) return false
  const sum = bins.reduce((acc, n, index) => acc + n * (index + 1), 0)
  return summary.average === (summary.count ? Math.round(sum * 10 / summary.count) / 10 : null)
}

export async function smoke(frontend, backend, request = fetch, dishId) {
  if (dishId !== undefined && (!Number.isSafeInteger(dishId) || dishId < 1 || dishId >= 1e15)) {
    throw new Error('Invalid restaurant dish ID')
  }
  const fe = origin(frontend)
  const be = origin(backend)
  const results = []

  async function check(path, validate, expected = 200) {
    const api = path.startsWith('/api/')
    const result = { path, expected, status: null, ok: false }
    results.push(result)
    try {
      const response = await request((api ? be : fe) + path, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
        headers: api ? { Origin: fe } : {},
      })
      result.status = response.status
      if (api && response.headers.get('access-control-allow-origin') !== fe) {
        result.reason = 'CORS'
        return
      }
      if (response.status !== expected) {
        result.reason = 'HTTP'
        return
      }
      const type = response.headers.get('content-type') || ''
      if (!type.includes(api ? 'application/json' : 'text/html')) {
        result.reason = 'content-type'
        return
      }
      const body = api ? await response.json() : await response.text()
      if (!validate(body)) {
        result.reason = 'unexpected response'
        return
      }
      result.ok = true
      return body
    } catch {
      result.reason = 'request or decoding failed'
    }
  }

  for (const path of ['/', '/search', '/login']) {
    await check(path, html => /id=["']root["']/.test(html) && html.includes('<script'))
  }
  await check('/api/health', b => b.status === 'ok')
  await check('/api/me', b => Boolean(b.error?.code), 401)
  await check('/api/dishes/categories', b => Array.isArray(b.data) && b.data.length &&
    b.data.every(c => c.code && c.name))
  const dishes = await check('/api/dishes?limit=1', b => Array.isArray(b.data) && hasId(b.data[0]))
  if (dishes) {
    const id = dishes.data[0].id
    await check('/api/dishes/' + id, b => b.data?.id === id)
    const recipes = await check('/api/dishes/' + id + '/recipes', b =>
      Array.isArray(b.data) && hasId(b.data[0]))
    if (recipes) {
      const recipeId = recipes.data[0].id
      await check('/api/recipes/' + recipeId, b =>
        b.data?.id === recipeId && b.data.dish_id === id && Array.isArray(b.data.ingredients))
    }
  }
  const posts = await check('/api/posts', b => Array.isArray(b.data) && hasId(b.data[0]) && b.data.every(p =>
    ['like_count', 'dislike_count', 'comment_count', 'share_count'].every(k =>
      Number.isInteger(p[k]) && p[k] >= 0)))
  if (posts) {
    await check('/api/posts/' + posts.data[0].id + '/comments', b => Array.isArray(b.data))
  }
  if (dishId !== undefined) {
    const list = await check('/api/restaurants?dish_id=' + dishId + '&limit=1', b => {
      const venue = b.data?.[0]
      return Array.isArray(b.data) && hasId(venue) && b.meta?.total >= 1 &&
        venue.status === 'ACTIVE' && Number.isFinite(venue.price) && venue.price >= 0 &&
        Number.isFinite(venue.location?.lat) && Number.isFinite(venue.location?.lng)
    })
    if (list) {
      const venue = list.data[0]
      await check('/api/restaurants/' + venue.id, b =>
        b.data?.id === venue.id && b.data.status === 'ACTIVE' && Array.isArray(b.data.menu) &&
        b.data.menu.some(item => item.dish?.id === dishId && item.price === venue.price) &&
        b.data.rating?.count === venue.rating?.count && b.data.rating?.average === venue.rating?.average)
      await check('/api/restaurants/' + venue.id + '/reviews?limit=1', b => reviewsMatch(b, venue.rating))
    }
  }
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const value = process.argv[4]
    if (process.argv.length > 5 || (value !== undefined && !/^[1-9]\d{0,14}$/.test(value))) {
      throw new Error('Invalid arguments')
    }
    const results = await smoke(process.argv[2], process.argv[3], fetch, value && Number(value))
    const passed = results.filter(r => r.ok).length
    console.log(JSON.stringify({ passed, total: results.length, results }, null, 2))
    if (passed !== results.length) process.exitCode = 1
  } catch {
    console.error('Usage: node scripts/do05-smoke.mjs <frontend-origin> <backend-origin> [dish-id]')
    process.exitCode = 2
  }
}
