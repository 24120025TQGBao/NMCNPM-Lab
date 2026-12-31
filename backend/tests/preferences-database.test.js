import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_Q = '33333333-3333-4333-8333-333333333333';
const LOCKED_L = '44444444-4444-4444-8444-444444444444';
let db;

async function runSqlFile(path) {
  await db.exec(await readFile(new URL(path, import.meta.url), 'utf8'));
}

async function useIdentity(id, role = 'authenticated') {
  await db.exec('reset role');
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false),
            set_config('request.jwt.claim.role', $2, false)`,
    [id, role]
  );
  await db.exec(`set role ${role}`);
}

beforeAll(async () => {
  db = await PGlite.create();
  for (const path of [
    '../../supabase/tests/fixture.sql',
    '../../supabase/legacy-migrations/202611110001_integrity.sql',
    '../../supabase/legacy-migrations/202611110002_access.sql'
  ]) {
    await runSqlFile(path);
  }

  await db.query('insert into auth.users(id) values ($1), ($2), ($3), ($4)', [
    USER_A,
    USER_B,
    ADMIN_Q,
    LOCKED_L
  ]);
  await db.query(
    `insert into public.nguoi_dung(ma_nd, ten_hien_thi, vai_tro, trang_thai) values
      ($1, 'User A', 'USER', 'ACTIVE'),
      ($2, 'User B', 'USER', 'ACTIVE'),
      ($3, 'Admin Q', 'ADMIN', 'ACTIVE'),
      ($4, 'Locked L', 'USER', 'LOCKED')`,
    [USER_A, USER_B, ADMIN_Q, LOCKED_L]
  );
  await db.exec(`
    insert into public.thuoc_tinh_mon(ma_tt, nhom_tt, gia_tri) values
      (1, 'LOAI_MON', 'Món nước'),
      (2, 'LOAI_MON', 'Món khô'),
      (3, 'KHAU_VI', 'Cay'),
      (4, 'KHAU_VI', 'Thanh');
  `);
}, 30000);

beforeEach(async () => {
  await db.exec(`
    reset role;
    select set_config('request.jwt.claim.sub', '', false),
           set_config('request.jwt.claim.role', '', false);
    delete from public.so_thich_nguoi_dung;
  `);
  await db.query(
    'insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 1), ($1, 3), ($2, 2)',
    [USER_A, USER_B]
  );
  await useIdentity(USER_A);
});

afterAll(async () => {
  await db?.close();
});

it('allows an active user to read, insert, and delete only their own preferences under RLS', async () => {
  const initial = await db.query('select ma_nd, ma_tt from public.so_thich_nguoi_dung order by ma_tt');
  expect(initial.rows).toEqual([
    { ma_nd: USER_A, ma_tt: 1 },
    { ma_nd: USER_A, ma_tt: 3 }
  ]);

  await db.query('insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 4)', [USER_A]);
  await db.query('delete from public.so_thich_nguoi_dung where ma_nd = $1 and ma_tt = 1', [USER_A]);

  const updated = await db.query('select ma_tt from public.so_thich_nguoi_dung order by ma_tt');
  expect(updated.rows.map(r => Number(r.ma_tt))).toEqual([3, 4]);
});

it('prevents User B and Admin Q from reading or modifying User A preferences under RLS', async () => {
  await useIdentity(USER_B);
  const bRows = await db.query('select ma_nd, ma_tt from public.so_thich_nguoi_dung order by ma_tt');
  expect(bRows.rows).toEqual([{ ma_nd: USER_B, ma_tt: 2 }]);

  await expect(
    db.query('insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 4)', [USER_A])
  ).rejects.toMatchObject({ code: '42501' });

  await db.query('delete from public.so_thich_nguoi_dung where ma_nd = $1', [USER_A]);

  await useIdentity(ADMIN_Q);
  const adminRows = await db.query('select ma_nd, ma_tt from public.so_thich_nguoi_dung');
  expect(adminRows.rows).toEqual([]);
  await expect(
    db.query('insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 4)', [USER_A])
  ).rejects.toMatchObject({ code: '42501' });

  // Verify User A's preferences are completely intact
  await useIdentity(USER_A);
  const aRows = await db.query('select ma_tt from public.so_thich_nguoi_dung order by ma_tt');
  expect(aRows.rows.map(r => Number(r.ma_tt))).toEqual([1, 3]);
});

it('blocks locked accounts from writing preferences and allows anon only to read dish attributes', async () => {
  await useIdentity(LOCKED_L);
  await expect(
    db.query('insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 1)', [LOCKED_L])
  ).rejects.toMatchObject({ code: '42501' });

  await useIdentity('', 'anon');
  const anonPrefs = await db.query('select ma_tt from public.so_thich_nguoi_dung');
  expect(anonPrefs.rows).toEqual([]);

  const attrs = await db.query('select ma_tt, nhom_tt, gia_tri from public.thuoc_tinh_mon order by ma_tt');
  expect(attrs.rows).toHaveLength(4);
});

it('rejects unknown attribute IDs via foreign key constraint', async () => {
  await expect(
    db.query('insert into public.so_thich_nguoi_dung(ma_nd, ma_tt) values ($1, 999)', [USER_A])
  ).rejects.toMatchObject({ code: '23503' });
});
