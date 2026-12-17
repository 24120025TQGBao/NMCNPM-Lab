// S12–16, S18, S43: run from backend with a separate, trusted BE22 checkout.
// No hosted database or HTTP endpoint. Supertest -> Express -> PGlite as anon.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import request from 'supertest'
import { PGlite } from '@electric-sql/pglite'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'

if (!process.argv[2]) throw Error('Expected path to the BE22 checkout')
const be = resolve(process.argv[2])
const dbVersion = '402f143'
const dbFile = path => execFileSync('git', ['show', dbVersion + ':supabase/hosted/' + path],
  { encoding: 'utf8' })
const sql = path => readFileSync(join(be, 'supabase', path), 'utf8')
process.env.NODE_ENV = 'test'
const { createApp } = await import(pathToFileURL(join(be, 'backend/src/app.js')))
const notices = []
const db = await PGlite.create({ extensions: { unaccent } })
const owner = '11111111-1111-4111-8111-111111111111'
const seed = dbFile('seeds/db18_demo_restaurants.sql')
  .replace('\\set ON_ERROR_STOP on', '').replace(":'db18_owner_id'", "'" + owner + "'")

async function setup() {
  await db.exec(sql('tests/fixture.sql').split('CREATE TABLE public.bai_dang')[0])
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated')
  for (const file of readdirSync(join(be, 'supabase/migrations')).sort()) {
    if (/^\d+_.*\.sql$/.test(file)) await db.exec(sql('migrations/' + file))
  }
  await db.exec(dbFile('migrations/202612150001_db18_restaurants.sql'))
  await db.exec(dbFile('migrations/202612170001_restaurant_review_score.sql'))
  await db.exec(sql('restaurants_read.sql'))
  await db.query('INSERT INTO auth.users(id) VALUES ($1)', [owner])
  await db.query("INSERT INTO nguoi_dung(ma_nd,ten_hien_thi) VALUES ($1,'QA')", [owner])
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
  return sample
}

const signatures = {
  search_public_restaurants: ['p_dish_id', 'p_lat', 'p_lng', 'p_radius_m', 'p_price_min',
    'p_price_max', 'p_page', 'p_limit'],
  get_public_restaurant: ['p_id'],
}
const restaurantsClient = {
  async rpc(name, args) {
    const keys = signatures[name]
    assert.ok(keys)
    const params = keys.map((key, i) => key + ' => $' + (i + 1))
    const { rows } = await db.query('SELECT public.' + name + '(' + params.join(',') + ') AS data',
      keys.map(key => args[key]))
    return rows[0]
  },
}
const api = request(createApp({ restaurantsClient }))
let checks = 0
async function get(query, status = 200, path = '') {
  const result = await api.get('/api/restaurants' + path).query(query)
  assert.equal(result.status, status, JSON.stringify({ query, status: result.status, error: result.body.error }))
  checks++
  return result.body
}

try {
  const { venue, dish } = await setup()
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
  // Simulate an existing REVIEW without stars, allowed by DB18 at 402f143.
  await db.exec('RESET ROLE')
  await db.query(`INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_quan,tieu_de,noi_dung,trang_thai)
    VALUES ($1,'REVIEW',$2,'Quán mẫu','Không có điểm','PUBLIC')`, [owner, venue])
  await db.exec('SET ROLE anon')
  const mixed = await get({}, 200, '/' + venue)
  console.log('Three rated reviews plus one unrated public review:', mixed.data.rating)
  assert.equal(mixed.data.rating.average, 4.3)
  assert.equal(mixed.data.rating.count, 4)
  await get({}, 404, '/999999')
  for (const invalid of [{ lat: 10 }, { lng: 100 }, { radius_m: 100 }, { ...q, radius_m: 0 },
    { price_min: 5, price_max: 4 }, { price_min: 1.001 }, { dish_id: 0 }, { limit: 51 }, { page: 0 }]) {
    await get(invalid, 400)
  }
  await db.exec('RESET ROLE')
  await db.query("UPDATE quan_an SET trang_thai='HIDDEN' WHERE ma_quan=$1", [venue])
  await db.exec('SET ROLE anon')
  await get({}, 404, '/' + venue)
  assert.equal((await get(q)).meta.total, 2)
  console.log('PASS HTTP checks:', checks)
} catch (error) {
  console.error('After', checks, 'requests:', error.message, error.detail ?? '')
  process.exitCode = 1
} finally {
  await db.close()
}
