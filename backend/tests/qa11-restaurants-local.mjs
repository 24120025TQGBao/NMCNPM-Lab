// S12–16, S18, S43, S49–50: run from backend with a separate, trusted BE22 checkout.
// No hosted database or HTTP endpoint. Supertest -> Express -> PGlite as anon.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import request from 'supertest'
import { PGlite } from '@electric-sql/pglite'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

if (!process.argv[2]) throw Error('Expected path to the BE22 checkout')
const be = resolve(process.argv[2])
const dbVersion = '575e375'
const reviewsVersion = 'c6ee57a'
const searchSql = execFileSync('git', ['show', '4d1c0ef:supabase/search_public_posts.sql'], { encoding: 'utf8' })
const pending = name => execFileSync('git', ['show', reviewsVersion + ':supabase/' + name],
  { encoding: 'utf8' })
const dbFile = path => execFileSync('git', ['show', dbVersion + ':supabase/' + path],
  { encoding: 'utf8' })
const sql = path => readFileSync(join(be, 'supabase', path), 'utf8')
process.env.NODE_ENV = 'test'
const { createApp } = await import(pathToFileURL(join(be, 'backend/src/app.js')))
const notices = []
const db = await PGlite.create({ extensions: { unaccent, pg_trgm } })
const owner = '11111111-1111-4111-8111-111111111111'
const reader = '22222222-2222-4222-8222-222222222222'
const seed = dbFile('seeds/db18_demo_restaurants.sql')
  .replace('\\set ON_ERROR_STOP on', '').replace(":'db18_owner_id'", "'" + owner + "'")

async function setup() {
  await db.exec(sql('tests/fixture.sql').split('CREATE TABLE public.bai_dang')[0])
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated')
  const versions = execFileSync('git', ['ls-tree', '--full-tree', '--name-only', dbVersion + ':supabase/migrations'],
    { encoding: 'utf8' }).split(/\r?\n/).filter(file => /^\d+_.*\.sql$/.test(file)).sort()
  assert.ok(versions.includes('202612180001_be22_restaurants_read.sql'))
  for (const file of versions) await db.exec(dbFile('migrations/' + file))
  console.log('DB migrations:', versions.length, versions.at(-1))
  // Pending BE21 and BE23 RPCs are applied only to this disposable database.
  await db.exec(pending('PENDING_be21_restaurants.sql'))
  await db.exec(searchSql)
  let reviewsReady = false
  await db.exec('BEGIN')
  try {
    await db.exec(pending('PENDING_be23_reviews.sql'))
    await db.exec('COMMIT')
    reviewsReady = true
  } catch (error) {
    await db.exec('ROLLBACK')
    if (error.code !== '42703') throw error
    failures++
    console.log('FAIL BE23 migration:', error.code, error.message)
  }
  for (const user of [owner, reader]) {
    await db.query('INSERT INTO auth.users(id) VALUES ($1)', [user])
    await db.query("INSERT INTO nguoi_dung(ma_nd,ten_hien_thi) VALUES ($1,'QA')", [user])
  }
  const dishes = new Set([...seed.matchAll(/\('DB18-\d+', '([^']+)', \d+\)/g)].map(m => m[1]))
  for (const name of dishes) await db.query('INSERT INTO mon_an(ten_mon) VALUES ($1)', [name])
  await db.exec(seed)
  await db.exec(seed)
  const { rows: [totals] } = await db.query(`
    SELECT (SELECT count(*)::int FROM quan_an WHERE la_du_lieu_mau) AS venues,
           (SELECT count(*)::int FROM thuc_don) AS menu
  `)
  assert.deepEqual(totals, { venues: 12, menu: 17 })
  console.log('DB18 seed x2', totals)
  const { rows: [sample] } = await db.query(`
    SELECT q.ma_quan::int AS venue, m.ma_mon::int AS dish
    FROM quan_an q, mon_an m WHERE q.ma_mau_db18='DB18-01' AND m.ten_mon='Phở bò'
  `)
  for (const [value, status] of [[4, 'PUBLIC'], [4, 'PUBLIC'], [5, 'PUBLIC'], [1, 'HIDDEN']]) {
    await db.query(`INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_quan,tieu_de,noi_dung,trang_thai,diem_danh_gia)
      VALUES ($1,'REVIEW',$2,'Quán mẫu','Ghi nhận của QA',$3,$4)`, [owner, sample.venue, status, value])
  }
  return { ...sample, reviewsReady }
}

const restaurantsClient = {
  async rpc(name, args) {
    assert.ok(['search_public_restaurants', 'get_public_restaurant'].includes(name))
    const keys = Object.keys(args)
    assert.ok(keys.every(key => /^[a-z_]+$/.test(key)))
    const params = keys.map((key, i) => key + ' => $' + (i + 1))
    const { rows } = await db.query('SELECT public.' + name + '(' + params.join(',') + ') AS data',
      keys.map(key => args[key]))
    return rows[0]
  },
}
const api = request(createApp({ restaurantsClient }))
let checks = 0
let failures = 0
function checkContract(label, actual, expected) {
  try {
    assert.deepEqual(actual, expected)
    console.log('PASS', label)
  } catch {
    failures++
    console.log('FAIL', label, { actual, expected })
  }
}
async function get(query, status = 200, path = '') {
  const result = await api.get('/api/restaurants' + path).query(query)
  assert.equal(result.status, status, JSON.stringify({ query, status: result.status, error: result.body.error }))
  checks++
  return result.body
}

try {
  const { venue, dish, reviewsReady } = await setup()
  await db.exec(sql('tests/restaurant_read_test.sql'), { onNotice: n => notices.push(n.message) })
  const passed = notices.filter(n => n.startsWith('PASS ')).length
  console.log('BE22 SQL assertions:', passed)
  assert.equal(passed, 11)
  await db.exec('SET ROLE anon')
  const all = await get({})
  assert.deepEqual(all.meta, { page: 1, limit: 20, total: 12 })
  assert.ok(all.data.every(r => r.is_demo && r.status === 'ACTIVE' && Object.keys(r.owner).join() === 'id'))
  const q = { dish_id: dish, lat: 10.78205, lng: 106.69845 }
  const list = await get(q)
  assert.deepEqual(list.data.map(r => r.price), [52000, 59000, 55000])
  assert.equal(list.data[0].distance_m, 0)
  assert.equal(list.data[0].id, venue)
  assert.deepEqual(list.data[0].rating, { average: 4.3, count: 3 })
  assert.deepEqual(list.data[1].rating, { average: null, count: 0 })
  const page = await get({ ...q, page: 2, limit: 1 })
  assert.equal(page.meta.total, 3)
  assert.deepEqual(page.data, [list.data[1]])
  const exact = await get({ ...q, radius_m: 100, price_min: 52000, price_max: 52000 })
  assert.deepEqual(exact.data.map(r => r.id), [venue])
  // A different dish at this very restaurant costs 54000.
  const empty = await get({ ...q, radius_m: 100, price_min: 54000, price_max: 54000 })
  assert.deepEqual(empty.data, [])
  assert.equal(empty.meta.total, 0)
  const detail = await get({}, 200, '/' + venue)
  assert.deepEqual(detail.data.rating, list.data[0].rating)
  assert.equal(detail.data.menu.find(item => item.dish.id === dish).price, 52000)
  // Existing rows without stars belong in total, but not in rating.count.
  await db.exec('RESET ROLE')
  await db.query(`INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_quan,tieu_de,noi_dung,trang_thai)
    VALUES ($1,'REVIEW',$2,'Quán mẫu','Không có điểm','PUBLIC')`, [owner, venue])
  await db.exec('SET ROLE anon')
  const mixed = await get({}, 200, '/' + venue)
  const { rows: [ratings] } = await db.query(`
    SELECT average_rating::float8 AS average, rating_count::int AS count
    FROM public.get_restaurant_ratings(ARRAY[$1::bigint])
  `, [venue])
  assert.deepEqual([ratings.average, ratings.count], [4.3, 3])
  if (reviewsReady) {
    const { rows: [{ reviews }] } = await db.query('SELECT public.get_public_reviews($1, 2, 0) AS reviews', [venue])
    assert.equal(reviews.total, 4)
    assert.deepEqual(reviews.summary, {
      average: 4.3, count: 3, distribution: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 },
    })
  } else console.log('BLOCKED BE23 review list and detail. Continuing with BE22 and interaction RPCs.')
  await get({}, 404, '/999999')
  for (const invalid of [{ lat: 10 }, { lng: 100 }, { radius_m: 100 }, { ...q, radius_m: 0 },
    { price_min: 5, price_max: 4 }, { price_min: 1.001 }, { dish_id: 0 }, { limit: 51 }, { page: 0 }]) {
    await get(invalid, 400)
  }
  const publicList = await get(q)
  const rating = { average: 4.3, count: 3 }
  checkContract('S43 detail rating', mixed.data.rating, rating)
  checkContract('S43 list rating', publicList.data.find(row => row.id === venue).rating, rating)
  const byName = await get({ ...q, q: '  pHo    mAy SOM  ', limit: 1 })
  checkContract('S49 q + dish + pagination', [byName.meta.total, byName.data.map(row => row.id)], [1, [venue]])
  const noMatch = await get({ q: 'zzzz-no-venue' })
  checkContract('S49 empty name result', noMatch.meta.total, 0)
  for (const value of [' ', 'x']) {
    const res = await api.get('/api/restaurants').query({ q: value })
    checkContract('S49 invalid q ' + JSON.stringify(value),
      [res.status, res.body.error?.code, res.body.error?.details?.[0]?.field],
      [400, 'VALIDATION_ERROR', 'q'])
  }
  await db.exec('RESET ROLE')
  const { rows: [post] } = await db.query(
    "SELECT ma_bai FROM bai_dang WHERE ma_quan=$1 AND trang_thai='PUBLIC' ORDER BY ma_bai LIMIT 1", [venue])
  for (const status of ['ACTIVE', 'HIDDEN', 'DELETED']) {
    await db.exec('BEGIN')
    if (status !== 'ACTIVE') {
      await db.query('UPDATE quan_an SET trang_thai=$1 WHERE ma_quan=$2', [status, venue])
      await db.exec('SET LOCAL ROLE anon')
      await get({}, 404, '/' + venue)
      assert.equal((await get(q)).meta.total, 2)
    }
    await db.exec('SET LOCAL ROLE anon')
    const searchReview = async (page, term = 'PHO MAY SOM') => {
      const { rows } = await db.query("SELECT public.search_public_posts($1,'REVIEW',$2,2) AS result", [term, page])
      return rows[0].result
    }
    const first = await searchReview(1)
    checkContract('S33 ' + status + ' search count', first.total, status === 'ACTIVE' ? 4 : 0)
    if (status === 'ACTIVE') {
      const second = await searchReview(2)
      const ids = [...first.data, ...second.data].map(item => item.id)
      checkContract('S34 distinct pages', [first.data.length, second.data.length, new Set(ids).size], [2, 2, 4])
      checkContract('S34 no matches', (await searchReview(1, 'zzzz-no-post')).total, 0)
    } else checkContract('S33 ' + status + ' no review content', first.data, [])
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)", [reader])
    await db.exec("SET LOCAL ROLE authenticated")
    if (reviewsReady) {
      const { rows: [review] } = await db.query('SELECT public.get_public_review($1) AS item', [post.ma_bai])
      assert.equal(review.item !== null, status === 'ACTIVE')
    }
    for (const [action, expression] of [
      ['reaction', "set_post_reaction($1,true)"],
      ['comment', "create_post_comment($1,'QA',NULL::bigint)"],
      ['share', 'share_public_post($1)'],
    ]) {
      await db.exec('SAVEPOINT probe')
      let result = 'accepted'
      try {
        await db.query('SELECT public.' + expression, [post.ma_bai])
      } catch (err) {
        result = err.message
      } finally {
        await db.exec('ROLLBACK TO SAVEPOINT probe')
      }
      checkContract('S50 ' + status + ' ' + action, result, status === 'ACTIVE' ? 'accepted' : 'ERR_POST_NOT_FOUND')
    }
    await db.exec('ROLLBACK')
  }
  console.log('HTTP envelope/status checks:', checks)
  console.log('Contract mismatches:', failures)
  if (failures) process.exitCode = 1
} catch (error) {
  console.error('After', checks, 'requests:', error.message, error.detail ?? '')
  process.exitCode = 1
} finally {
  await db.close()
}
