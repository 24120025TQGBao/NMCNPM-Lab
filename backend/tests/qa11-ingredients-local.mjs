// Run KAN-298 SQL assertions with the current baseline instead of legacy migrations.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'

if (!process.argv[2]) throw Error('Provide a checkout of search-ingredients')
const root = join(process.argv[2], 'supabase')
const sql = name => readFileSync(join(root, name), 'utf8')
const db = await PGlite.create({ extensions: { unaccent } })
try {
  await db.exec(sql('tests/fixture.sql').split('CREATE TABLE public.bai_dang')[0])
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated')
  for (const file of readdirSync(join(root, 'migrations')).sort()) {
    if (/^\d+_.*\.sql$/.test(file)) await db.exec(sql('migrations/' + file))
  }
  await db.exec(`
    CREATE FUNCTION test_assert(passed boolean, label text)
    RETURNS void LANGUAGE plpgsql AS $$
    BEGIN
      IF passed IS NOT TRUE THEN RAISE EXCEPTION '%', label; END IF;
    END $$;
    INSERT INTO nguyen_lieu(ma_nl, ten_nl, la_gia_vi_co_ban) OVERRIDING SYSTEM VALUE VALUES (10, 'Hành lá', false);
    INSERT INTO nguyen_lieu_dong_nghia(ten_goi,ma_nl) VALUES ('Hành xanh', 10);
  `)
  const source = sql('tests/ingredient_dictionary.sql')
  const start = source.indexOf('-- TC01: Tim theo tu giua ten dong nghia.')
  const end = source.indexOf("SELECT 'ingredient dictionary PASS'", start)
  assert.ok(start > 0 && end > start)
  const checks = source.slice(start, end)
  assert.equal(checks.match(/SELECT test_assert\(/g)?.length, 10)
  // The current baseline uses GENERATED ALWAYS identities, unlike the legacy fixture.
  await db.exec(checks.replace(/(INSERT INTO nguyen_lieu\(ma_nl, ten_nl, la_gia_vi_co_ban\))/, '$1 OVERRIDING SYSTEM VALUE'))
  console.log('PASS KAN-298 TC01–TC10 on numbered migrations')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await db.close()
}
