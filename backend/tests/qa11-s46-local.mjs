// Run explicitly with node tests/qa11-s46-local.mjs. Uses an in-memory database only.
// Fixture adapted from Linh's BE20 handoff c260308. Test each state independently.
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { unaccent } from '@electric-sql/pglite/contrib/unaccent'

const root = new URL('../../supabase/', import.meta.url)
const sql = path => readFileSync(new URL(path, root), 'utf8')
const db = await PGlite.create({ extensions: { unaccent } })
try {
  await db.exec(sql('tests/fixture.sql').split('CREATE TABLE public.bai_dang')[0])
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated')
  const versions = readdirSync(new URL('migrations/', root)).filter(f => /^\d+_.*\.sql$/.test(f)).sort()
  for (const file of versions) await db.exec(sql('migrations/' + file))
  console.log('S46 migrations:', versions.length, versions.at(-1))
  const owner = '11111111-1111-4111-8111-111111111111'
  await db.exec(`
    INSERT INTO auth.users(id) VALUES ('${owner}');
    INSERT INTO nguoi_dung(ma_nd,ten_hien_thi) VALUES ('${owner}','QA');
    INSERT INTO mon_an(ten_mon,mo_ta_ngan,hinh_anh) VALUES ('─Éß║¡u luß╗Öc','M├│n thß╗¡','image');
    INSERT INTO cong_thuc(ma_mon,ma_nguoi_tao,ten_ct,thoi_gian_phut)
      VALUES (1,'${owner}','─Éß║¡u luß╗Öc',20);
    INSERT INTO nguyen_lieu(ten_nl) VALUES ('─Éß║¡u');
    INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl,vai_tro_nl) VALUES (1,1,'PRIMARY');
    INSERT INTO buoc_cong_thuc(ma_ct,stt,noi_dung) VALUES (1,1,'Luß╗Öc ─æß║¡u');
    INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai)
      VALUES ('${owner}','RECIPE',1,'─Éß║¡u luß╗Öc','M├│n thß╗¡','PUBLIC');
    INSERT INTO nhom_di_ung(ma_nhom,slug,ten_nhom)
      VALUES (990,'gao-test','Gß║ío'), (991,'dau-test','─Éß║¡u');
    UPDATE nguyen_lieu_nhom_di_ung SET ma_nhom=991,chua_ro=false WHERE ma_nl=1;
  `)
  for (const status of ['PUBLIC', 'HIDDEN', 'DELETED']) {
    await db.exec('BEGIN')
    await db.query('UPDATE bai_dang SET trang_thai=$1 WHERE ma_bai=1', [status])
    const { rows: [actual] } = await db.query(`
      SELECT get_catalog_recipe(1) IS NOT NULL AS detail,
        EXISTS (SELECT 1 FROM match_dishes_v2('{1}',false,100,0,'{}') WHERE ma_ct=1) AS matched,
        EXISTS (SELECT 1 FROM match_dishes_v2('{}',false,100,0,'{990}') WHERE ma_ct=1) AS suggested
    `)
    await db.exec('ROLLBACK')
    const expected = status === 'PUBLIC'
    const ok = Object.values(actual).every(flag => flag === expected)
    console.log(status, { expected, ...actual, ok })
    if (!ok) process.exitCode = 1
  
    await db.exec('BEGIN');

await db.exec(`
  UPDATE bai_dang
  SET trang_thai = 'HIDDEN'
  WHERE ma_bai = 1;
`);

const { rows: [recipe] } = await db.query(`
  INSERT INTO cong_thuc (
    ma_mon, ten_ct, thoi_gian_phut
  )
  VALUES (1, 'Công thức dataset thay thế', 20)
  RETURNING ma_ct;
`);

await db.query(`
  INSERT INTO ct_nguyen_lieu (
    ma_ct, ma_nl, vai_tro_nl
  )
  VALUES ($1, 1, 'PRIMARY');
`, [recipe.ma_ct]);

for (const role of ['anon', 'authenticated']) {
  await db.exec(`SET LOCAL ROLE ${role}`);

  const { rows: [actual] } = await db.query(`
    SELECT
      EXISTS (
        SELECT 1
        FROM match_dishes_v2('{1}', false, 100, 0, '{}')
        WHERE ma_ct = $1
      ) AS matched,
      EXISTS (
        SELECT 1
        FROM match_dishes_v2('{}', false, 100, 0, '{990}')
        WHERE ma_ct = $1
      ) AS suggested;
  `, [recipe.ma_ct]);

  const ok = actual.matched && actual.suggested;

  console.log('Fallback recipe:', role, {
    ...actual,
    ok
  });

  if (!ok) process.exitCode = 1;

  await db.exec('RESET ROLE');
}

await db.exec('ROLLBACK');
  
  }
} finally {
  await db.close()
}
