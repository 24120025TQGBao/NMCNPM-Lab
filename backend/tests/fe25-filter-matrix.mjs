// Run explicitly with node --test tests/fe25-filter-matrix.mjs from backend.
// Execute the two production SQL functions over isolated, synthetic tables.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'
import request from 'supertest'

process.env.NODE_ENV = 'test'
const { createApp } = await import('../src/app.js')
const baseline = readFileSync(new URL('../../supabase/migrations/202612100001_hosted_baseline.sql', import.meta.url), 'utf8')

function definition(name) {
  const start = baseline.indexOf('CREATE OR REPLACE FUNCTION public.' + name + '(')
  const end = baseline.indexOf('$function$;', start)
  assert.ok(start >= 0 && end > start, 'Missing SQL definition: ' + name)
  return baseline.slice(start, end + '$function$;'.length)
}

test('FE25 combined search against the baseline SQL', async t => {
  const db = new PGlite({ extensions: { unaccent } })
  t.after(() => db.close())
  await db.exec(`
    CREATE SCHEMA extensions;
    CREATE EXTENSION unaccent WITH SCHEMA extensions;
    CREATE TABLE mon_an (ma_mon bigint, ten_mon text, mo_ta_ngan text, hinh_anh text, trang_thai text);
    CREATE TABLE cong_thuc (ma_ct bigint, ma_mon bigint, thoi_gian_phut int, trang_thai text);
    CREATE TABLE bai_dang (ma_ct bigint, trang_thai text, loai_bai text);
    CREATE TABLE thuoc_tinh_mon (ma_tt bigint, nhom_tt text, gia_tri text);
    CREATE TABLE mon_an_thuoc_tinh (ma_mon bigint, ma_tt bigint);
    CREATE TABLE mon_an_tag (ma_mon bigint, ma_tag bigint);
    CREATE TABLE tag (ma_tag bigint, slug text);
    CREATE TABLE nguyen_lieu (ma_nl bigint);
    CREATE TABLE ct_nguyen_lieu (ma_ct bigint, ma_nl bigint);
    INSERT INTO mon_an (ma_mon, ten_mon, trang_thai) VALUES
      (1, 'Phở gà', 'ACTIVE'), (2, 'Phở bò', 'ACTIVE'), (3, 'Phở ẩn', 'HIDDEN');
    INSERT INTO cong_thuc VALUES
      (1, 1, 30, 'ACTIVE'), (2, 1, 10, 'HIDDEN'), (3, 2, 15, 'ACTIVE'), (4, 3, 10, 'ACTIVE');
    INSERT INTO thuoc_tinh_mon VALUES
      (1, 'Loại món', 'Món nước'), (2, 'Khẩu vị', 'Cay'), (3, 'Khẩu vị', 'Mặn');
    INSERT INTO mon_an_thuoc_tinh VALUES (1,1),(1,2),(2,1),(2,3),(3,1),(3,2);
  `)
  await db.exec(definition('catalog_recipe_is_public'))
  await db.exec(definition('search_catalog_dishes'))
  const client = {
    async rpc(name, p) {
      assert.equal(name, 'search_catalog_dishes')
      const result = await db.query(
        'SELECT public.search_catalog_dishes($1,$2,$3,$4,$5,$6,$7,$8) AS data',
        [p.p_search, p.p_tag_codes, p.p_category, p.p_flavor, p.p_max_cook_time,
          p.p_ingredient_ids, p.p_page, p.p_limit],
      )
      return result.rows[0]
    },
  }
  const app = createApp({ dishesClient: client })
  const input = { search: 'pho', category: 'MON_NUOC', flavor: 'CAY', max_cook_time: 30 }
  for (const [title, change, expected] of [
    ['includes the boundary and excludes hidden dishes', {}, [1]],
    ['excludes a faster hidden recipe', { max_cook_time: 29 }, []],
    ['keeps the name constraint', { search: 'bun' }, []],
    ['keeps the category constraint', { category: 'MON_BANH' }, []],
    ['keeps the flavor constraint', { flavor: 'NGOT' }, []],
    ['returns a different matching dish', { flavor: 'MAN' }, [2]],
  ]) {
    await t.test(title, async () => {
      const { body } = await request(app).get('/api/dishes').query({ ...input, ...change }).expect(200)
      assert.deepEqual(body.data.map(dish => dish.id), expected)
      assert.equal(body.meta.total, expected.length)
    })
  }
})
