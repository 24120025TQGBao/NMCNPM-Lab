import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const LOCKED = '33333333-3333-4333-8333-333333333333';
let db;

async function runSqlFile(path) {
  await db.exec(await readFile(new URL(path, import.meta.url), 'utf8'));
}

async function useIdentity(id, role = 'authenticated') {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false),
    set_config('request.jwt.claim.role', $2, false)`, [id, role]);
  await db.exec(`set role ${role}`);
}

async function updateProfile(name, avatar, notes) {
  await db.query('select public.update_own_profile($1, $2, $3)', [name, avatar, notes]);
}

async function replaceAllergies(groups, restrictions) {
  await db.query('select public.replace_own_allergies($1::bigint[], $2::jsonb)', [groups, JSON.stringify(restrictions)]);
}

async function getAllergies() {
  const { rows } = await db.query('select public.get_own_allergies() as result');
  return rows[0].result;
}

beforeAll(async () => {
  db = await PGlite.create();
  for (const path of [
    '../../supabase/tests/fixture.sql',
    '../../supabase/legacy-migrations/202611110001_integrity.sql',
    '../../supabase/legacy-migrations/202611110002_access.sql',
    './fixtures/profile-allergy-schema.sql',
    '../../supabase/legacy-migrations/202611300001_profile_allergy_api.sql'
  ]) await runSqlFile(path);

  await db.query('insert into auth.users(id) values ($1), ($2), ($3)', [OWNER, OTHER, LOCKED]);
  await db.query(`insert into nguoi_dung(ma_nd, ten_hien_thi, trang_thai)
    values ($1, 'Owner', 'ACTIVE'), ($2, 'Other', 'ACTIVE'), ($3, 'Locked', 'LOCKED')`, [OWNER, OTHER, LOCKED]);
  await db.query(`insert into ho_so_an_uong(ma_nd) values ($1), ($2), ($3)
    on conflict (ma_nd) do nothing`, [OWNER, OTHER, LOCKED]);
  await db.exec(`insert into nhom_di_ung(ma_nhom, slug, ten_nhom) values (2, 'a', 'A'), (7, 'b', 'B');
    insert into nguyen_lieu(ma_nl, ten_nl) values (3, 'Ingredient A'), (9, 'Ingredient B');`);
}, 30000);

beforeEach(async () => {
  await db.exec(`reset role;
    select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
    delete from di_ung_ho_so;
    delete from han_che_nguyen_lieu;`);
  await db.query('insert into di_ung_ho_so(ma_nd, ma_nhom) values ($1, 2), ($2, 7)', [OWNER, OTHER]);
  await db.query(`insert into han_che_nguyen_lieu(ma_nd, ma_nl, loai_han_che)
    values ($1, 3, 'ALLERGY'), ($2, 9, 'AVOID')`, [OWNER, OTHER]);
  await useIdentity(OWNER);
});

afterAll(async () => { await db?.close(); });

it('updates both profile tables as the JWT owner and supports clearing optional fields', async () => {
  await updateProfile('Changed', 'https://example.test/avatar', 'Notes');
  const { rows } = await db.query(`select n.ten_hien_thi, n.anh_dai_dien, p.ghi_chu_an_uong
    from nguoi_dung n join ho_so_an_uong p using (ma_nd)`);
  expect(rows).toEqual([{
    ten_hien_thi: 'Changed', anh_dai_dien: 'https://example.test/avatar', ghi_chu_an_uong: 'Notes'
  }]);
  await updateProfile('Cleared', null, null);
  expect((await db.query(`select n.anh_dai_dien, p.ghi_chu_an_uong
    from nguoi_dung n join ho_so_an_uong p using (ma_nd)`)).rows)
    .toEqual([{ anh_dai_dien: null, ghi_chu_an_uong: null }]);
  await useIdentity(OTHER);
  expect((await db.query('select ten_hien_thi from nguoi_dung')).rows).toEqual([{ ten_hien_thi: 'Other' }]);
});

it('uses RLS to hide other profiles and allergy rows from the caller', async () => {
  for (const table of ['nguoi_dung', 'ho_so_an_uong', 'di_ung_ho_so', 'han_che_nguyen_lieu']) {
    expect((await db.query(`select ma_nd from ${table} where ma_nd=$1`, [OTHER])).rows).toEqual([]);
  }
  await expect(db.query('insert into di_ung_ho_so (ma_nd, ma_nhom) values ($1, 2)', [OTHER]))
    .rejects.toMatchObject({ code: '42501' });
  await expect(db.query("insert into han_che_nguyen_lieu values ($1, 3, 'AVOID')", [OTHER]))
    .rejects.toMatchObject({ code: '42501' });
});

it('replaces both lists, and rolls back if a referenced group or ingredient is missing', async () => {
  const original = await getAllergies();
  expect(original).toEqual({ allergy_group_ids: [2], ingredient_restrictions: [{ ingredient_id: 3, type: 'ALLERGY' }] });
  await expect(replaceAllergies([99], [])).rejects.toMatchObject({ code: '23503' });
  await expect(replaceAllergies([7], [{ ingredient_id: 99, type: 'AVOID' }]))
    .rejects.toMatchObject({ code: '23503' });
  expect(await getAllergies()).toEqual(original);

  await replaceAllergies([7], [{ ingredient_id: 3, type: 'AVOID' }]);
  expect(await getAllergies()).toEqual({
    allergy_group_ids: [7], ingredient_restrictions: [{ ingredient_id: 3, type: 'AVOID' }]
  });
  await replaceAllergies([], []);
  expect(await getAllergies()).toEqual({ allergy_group_ids: [], ingredient_restrictions: [] });
  await useIdentity(OTHER);
  expect(await getAllergies()).toEqual({
    allergy_group_ids: [7], ingredient_restrictions: [{ ingredient_id: 9, type: 'AVOID' }]
  });
});

it('rejects access through the new RPCs for locked or anonymous identities', async () => {
  await useIdentity(LOCKED);
  await expect(updateProfile('Rejected', null, null)).rejects.toMatchObject({ code: '42501' });
  await expect(replaceAllergies([], [])).rejects.toMatchObject({ code: '42501' });
  expect(await getAllergies()).toBeNull();
  await useIdentity('', 'anon');
  await expect(getAllergies()).rejects.toMatchObject({ code: '42501' });
});
