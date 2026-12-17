import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { it, expect } from 'vitest';

it('DA05 SQL uses active DB20 DDL, preserves raw/source/time and supports private normalization', async () => {
  const db = await PGlite.create();
  try {
    const migrations = new URL('../../supabase/migrations/', import.meta.url);
    const names = (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort();
    expect(names).toHaveLength(9);
    const baseline = await readFile(new URL(names[0], migrations), 'utf8');
    // Execute the real DB20 schema projection, constraints, grants and policies.
    // Other application tables/RPCs are exercised by the existing release suites.
    const ddl = baseline.match(/CREATE TABLE "app_private"\."du_lieu_tho" \([\s\S]*?\n\);/)[0];
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA app_private;
      GRANT USAGE ON SCHEMA app_private TO anon, authenticated, service_role;
      CREATE FUNCTION app_private.is_admin() RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT current_setting('test.is_admin', true) = 'true' $$;`);
    await db.exec(ddl);
    const statements = baseline.split(';').filter(s => /(?:ALTER TABLE|CREATE POLICY|GRANT )/.test(s)
      && /"app_private"\."du_lieu_tho"/.test(s));
    for (const sql of statements) await db.exec(sql + ';');
    await db.exec('GRANT USAGE ON SEQUENCE app_private.du_lieu_tho_id_seq TO authenticated, service_role');
    const crawler = await readFile(new URL('../scripts/crawler/crawl.mjs', import.meta.url), 'utf8');
    const insert = crawler.match(/`(INSERT INTO app_private\.du_lieu_tho[\s\S]*?RETURNING id)`/)[1];
    const lookup = crawler.match(/`(SELECT id\s+FROM app_private\.du_lieu_tho[\s\S]*?LIMIT 1)`/)[1];
    const url = 'https://www.dienmayxanh.com/vao-bep/cach-lam-pho-bo-12345';
    const html = '<html><h1>Phở bò</h1></html>';
    const time = new Date().toISOString();
    await db.exec('SET ROLE service_role');
    await db.query(insert, ['DIENMAYXANH_VAO_BEP', url, html, time, null]);
    expect((await db.query(lookup, ['DIENMAYXANH_VAO_BEP', url])).rows).toHaveLength(1);
    const row = (await db.query('SELECT * FROM app_private.du_lieu_tho')).rows[0];
    expect(row).toMatchObject({nguon: 'DIENMAYXANH_VAO_BEP', url_nguon: url,
      noi_dung_tho: html, loai_noi_dung: 'HTML', giay_phep: null, trang_thai_xu_ly: 'CHUA_CHUAN_HOA'});
    expect(new Date(row.ngay_thu_thap).toISOString()).toBe(time);
    await db.exec("UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly = 'DA_CHUAN_HOA'");
    expect((await db.query('SELECT trang_thai_xu_ly FROM app_private.du_lieu_tho')).rows[0].trang_thai_xu_ly).toBe('DA_CHUAN_HOA');
    await db.exec('RESET ROLE; SET ROLE anon');
    await expect(db.query('SELECT * FROM app_private.du_lieu_tho')).rejects.toThrow(/permission denied/);
    await db.exec('RESET ROLE; SET ROLE authenticated');
    expect((await db.query('SELECT * FROM app_private.du_lieu_tho')).rows).toHaveLength(0);
    await expect(db.query(insert, ['DIENMAYXANH_VAO_BEP', url, html, time, null])).rejects.toThrow(/row-level security/);
    await db.exec("RESET ROLE; SELECT set_config('test.is_admin', 'true', false); SET ROLE authenticated");
    expect((await db.query('SELECT * FROM app_private.du_lieu_tho')).rows).toHaveLength(1);
  } finally {
    await db.close();
  }
}, 15000);
