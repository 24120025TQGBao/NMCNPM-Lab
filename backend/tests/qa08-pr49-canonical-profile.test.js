// Targeted regression for migration 002; not a full baseline/backup rehearsal.
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
let db;
const file = name => readFile(new URL(`../../supabase/${name}`, import.meta.url), 'utf8');
async function identity(id) {
  await db.exec('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
}
async function restrictions() {
  return (await db.query('select public.get_own_allergies() as value')).rows[0].value;
}
beforeAll(async () => {
  db = await PGlite.create();
  for (const name of ['tests/fixture.sql', 'legacy-migrations/202611110001_integrity.sql', 'legacy-migrations/202611110002_access.sql']) await db.exec(await file(name));
  const baseline = await file('migrations/202612100001_hosted_baseline.sql');
  // Use exact canonical DDL/policies from the reviewed baseline, not old BE13 tables.
  for (const table of ['nhom_di_ung', 'han_che_an_uong']) {
    const ddl = baseline.match(new RegExp(`CREATE TABLE "public"\\."${table}" \\([\\s\\S]*?\\n\\);`));
    if (!ddl) throw Error(`Missing baseline table ${table}`);
    await db.exec(ddl[0]);
    for (const line of baseline.split('\n')) {
      if ((line.startsWith(`ALTER TABLE "public"."${table}"`) && /ADD CONSTRAINT|ENABLE ROW LEVEL SECURITY/.test(line))
        || (line.startsWith('CREATE POLICY ') && line.includes(`ON "public"."${table}"`))
        || (line.startsWith('GRANT ') && line.includes(`"public"."${table}"`))
        || (line.startsWith('GRANT ') && line.includes(`"public"."${table}_ma_han_che_seq"`))) await db.exec(line);
    }
  }
  await db.query('insert into auth.users(id) values ($1),($2),($3)', [A, B, ADMIN]);
  await db.query("insert into nguoi_dung(ma_nd,ten_hien_thi,vai_tro) values ($1,'A','USER'),($2,'B','USER'),($3,'Admin','ADMIN')", [A, B, ADMIN]);
  await db.exec("insert into nhom_di_ung(ma_nhom,slug,ten_nhom) values (2,'test-group','Test group'); insert into nguyen_lieu(ma_nl,ten_nl) values (3,'Test ingredient')");
  await db.query("insert into han_che_an_uong(ma_nd,loai_han_che,ma_nl) values ($1,'AVOID',3),($2,'ALLERGY',3)", [A, B]);
  await db.exec(await file('migrations/202612100002_be13_profile_allergy.sql'));
}, 30000);
beforeEach(async () => { await db.exec('begin'); });
afterEach(async () => { await db.exec('rollback'); });
afterAll(async () => { await db?.close(); });

it('C43/C44 preserves existing canonical restrictions and backfills profiles without legacy tables', async () => {
  const { rows } = await db.query("select to_regclass('di_ung_ho_so') as old_groups, to_regclass('ho_so_an_uong') as profile");
  expect(rows[0].old_groups).toBeNull();
  expect(rows[0].profile).toBe('ho_so_an_uong');
  expect((await db.query('select count(*)::int as n from ho_so_an_uong')).rows[0].n).toBe(3);
  await identity(A);
  expect(await restrictions()).toEqual({ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 3, type: 'AVOID' }] });
  await db.query('select public.update_own_profile($1,$2,$3)', ['Changed', null, 'Notes']);
  expect((await db.query('select ghi_chu_an_uong from ho_so_an_uong where ma_nd=$1', [A])).rows).toEqual([{ ghi_chu_an_uong: 'Notes' }]);
});

it('C10/C44 rolls back a failed canonical replacement and preserves another owner', async () => {
  await identity(A);
  const original = await restrictions();
  for (const [groups, list] of [[[99], []], [[2], [{ ingredient_id: 99, type: 'AVOID' }]]]) {
    await db.exec('savepoint invalid_reference');
    await expect(db.query('select public.replace_own_allergies($1,$2::jsonb)', [groups, JSON.stringify(list)])).rejects.toMatchObject({ code: '23503' });
    await db.exec('rollback to savepoint invalid_reference');
    expect(await restrictions()).toEqual(original);
  }
  await db.query("select public.replace_own_allergies(array[2]::bigint[], '[{\"ingredient_id\":3,\"type\":\"ALLERGY\"}]'::jsonb)");
  expect(await restrictions()).toEqual({ allergy_group_ids: [2], ingredient_restrictions: [{ ingredient_id: 3, type: 'ALLERGY' }] });
  await db.query("select public.replace_own_allergies('{}'::bigint[],'[]'::jsonb)");
  expect(await restrictions()).toEqual({ allergy_group_ids: [], ingredient_restrictions: [] });
  await identity(B);
  expect(await restrictions()).toEqual({ allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: 3, type: 'ALLERGY' }] });
});

it('C12 even an ADMIN cannot read or update another user dietary profile', async () => {
  await identity(ADMIN);
  for (const table of ['han_che_an_uong', 'ho_so_an_uong']) {
    expect((await db.query(`select ma_nd from ${table} where ma_nd=$1`, [A])).rows).toEqual([]);
  }
  expect((await db.query("update ho_so_an_uong set ghi_chu_an_uong='Other' where ma_nd=$1 returning ma_nd", [A])).rows).toEqual([]);
  await expect(db.query("insert into han_che_an_uong(ma_nd,loai_han_che,ma_nl) values ($1,'AVOID',3)", [A])).rejects.toMatchObject({ code: '42501' });
});
