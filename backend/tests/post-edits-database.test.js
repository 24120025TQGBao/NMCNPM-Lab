import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const sql = file => readFile(new URL('../../supabase/' + file, import.meta.url), 'utf8');
let db;

async function identity(id, role = 'authenticated') {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [id]);
  await db.exec('SET LOCAL ROLE ' + role);
}

async function value(expression, args = []) {
  const { rows } = await db.query('SELECT ' + expression + ' AS value', args);
  return rows[0].value;
}

const ingredients = [{ name: 'Muối', role: 'PRIMARY', quantity: 2, unit: 'g' }, { name: 'Tiêu' }];
const steps = [{ content: 'Trộn đều' }, { content: 'Nấu chín' }];
const detail = () => value('public.get_public_post(1)');
const edit = (items = ingredients, dish = 1) => value(
  'public.update_post_with_recipe(1, $1, $2, NULL, $3, $4)',
  [dish, 'Công thức mới', JSON.stringify(items), JSON.stringify(steps)]
);

beforeAll(async () => {
  db = await PGlite.create({ extensions: { unaccent } });
  // Chỉ lấy vai trò và auth của fixture. Các bảng, trigger và RLS lấy từ migration thật.
  const fixture = await sql('tests/fixture.sql');
  await db.exec(fixture.split('CREATE TABLE public.bai_dang')[0]);
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated');
  for (const file of [
    '202612100001_hosted_baseline.sql',
    '202612100004_like_dislike.sql',
    '20261210131208_secure_post_recipe_rpc.sql',
    '202612110001_post_comments_read_reply.sql',
    'PENDING_be24_post_edit_drafts.sql'
  ]) {
    await db.exec(await sql('migrations/' + file));
  }
  await db.exec(`
    INSERT INTO auth.users(id) VALUES ('${owner}'), ('${other}');
    INSERT INTO nguoi_dung(ma_nd, ten_hien_thi) VALUES ('${owner}', 'Minh'), ('${other}', 'Lan');
    INSERT INTO mon_an(ten_mon) VALUES ('Món cũ'), ('Món khác');
    INSERT INTO cong_thuc(ma_mon, ma_nguoi_tao, ten_ct) VALUES (1, '${owner}', 'Tên cũ');
    INSERT INTO nguyen_lieu(ten_nl) VALUES ('Gạo'), ('Muối');
    INSERT INTO ct_nguyen_lieu(ma_ct, ma_nl, vai_tro_nl) VALUES (1, 1, 'PRIMARY');
    INSERT INTO buoc_cong_thuc(ma_ct, stt, noi_dung) VALUES (1, 1, 'Vo gạo');
    INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
      VALUES ('${owner}', 'RECIPE', 1, 'Tên cũ', 'Nội dung cũ', 'PUBLIC');
  `);
}, 30000);

beforeEach(async () => {
  await db.exec('BEGIN');
  await identity(owner);
});
afterEach(async () => { await db.exec('ROLLBACK'); });
afterAll(async () => { await db?.close(); });

it('replaces the recipe in order and retains reactions, comments, shares and author', async () => {
  await value("public.set_post_reaction(1, 'like'::text)");
  await value("public.create_post_comment(1, 'Hay quá', NULL::bigint)");
  await value('public.share_public_post(1)');
  const before = await detail();
  const result = await edit();
  expect(result).toMatchObject({
    ...before, type: 'RECIPE', title: 'Công thức mới', content: 'Công thức mới',
    edited_at: expect.any(String), like_count: 1, my_reaction: 'like', comment_count: 1, share_count: 1,
    ingredients: [
      { ingredient_id: 2, ...ingredients[0] },
      { name: 'Tiêu', role: 'SECONDARY', unit: null, quantity: null }
    ],
    steps: steps.map((step, i) => ({ ...step, order: i + 1 }))
  });
  expect(await value('(SELECT ten_ct FROM cong_thuc WHERE ma_ct = 1)')).toBe(result.title);
  expect(await value('(SELECT to_jsonb(sua_luc) FROM bai_dang WHERE ma_bai = 1)')).toBe(result.edited_at);
});

it('rolls back both child tables, the recipe and a new dictionary entry on a late duplicate', async () => {
  const before = await detail();
  await db.exec('SAVEPOINT failed_edit');
  await expect(edit([...ingredients, { ingredient_id: 2 }])).rejects.toThrow('ERR_INGREDIENT_DUPLICATE');
  await db.exec('ROLLBACK TO failed_edit');
  expect(await detail()).toEqual(before);
  expect(await value('(SELECT ten_ct FROM cong_thuc WHERE ma_ct = 1)')).toBe('Tên cũ');
  expect(await value('(SELECT sua_luc FROM bai_dang WHERE ma_bai = 1)')).toBeNull();
  await db.exec('RESET ROLE');
  expect(await value("EXISTS (SELECT FROM nguyen_lieu WHERE ten_nl = 'Tiêu')")).toBe(false);
});

it.each(['PUBLIC', 'HIDDEN', 'DELETED', 'DRAFT'])('rejects a recipe shared with a %s post without changing it', async status => {
  await identity('', 'postgres');
  await db.query(`
    INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
    VALUES ($1, 'RECIPE', 1, 'Bài khác', 'Giữ nguyên', $2)`, [other, status]);
  await identity(owner);
  const before = await detail();
  await db.exec('SAVEPOINT shared_edit');
  await expect(edit()).rejects.toThrow('ERR_RECIPE_SHARED');
  await db.exec('ROLLBACK TO shared_edit');
  expect(await detail()).toEqual(before);
  await db.exec('RESET ROLE');
  expect(await value('(SELECT ten_ct FROM cong_thuc)')).toBe('Tên cũ');
  expect(await value('(SELECT count(*) FROM bai_dang WHERE ma_ct = 1)')).toBe(2);
});

it('denies anonymous execution', async () => {
  await identity('', 'anon');
  await expect(edit()).rejects.toMatchObject({ code: '42501' });
});

it('rejects a different author even on direct RPC calls', async () => {
  await identity(other);
  await expect(edit()).rejects.toThrow('ERR_NOT_OWNER');
});

it('rejects changing dish without relying on the HTTP validation', async () => {
  await expect(edit(ingredients, 2)).rejects.toThrow('ERR_DISH_CHANGED');
});

it('requires PRIMARY on direct RPC calls', async () => {
  await expect(edit([{ ingredient_id: 1 }])).rejects.toThrow('ERR_PRIMARY_INGREDIENT_REQUIRED');
});

it.each([
  ['HIDDEN', owner, 'ERR_NOT_EDITABLE'],
  ['HIDDEN', other, 'ERR_POST_NOT_FOUND'],
  ['DRAFT', owner, 'ERR_POST_NOT_FOUND'],
  ['DELETED', owner, 'ERR_POST_NOT_FOUND']
])('checks %s under the lock for %s', async (status, id, error) => {
  await identity('', 'postgres');
  await db.query('UPDATE bai_dang SET trang_thai = $1 WHERE ma_bai = 1', [status]);
  await identity(id);
  await expect(edit()).rejects.toThrow(error);
});

it('soft deletion affects one public row once and hides it from reads and interactions', async () => {
  const remove = () => db.query(`UPDATE bai_dang SET trang_thai = 'DELETED'
    WHERE ma_bai = 1 AND ma_tac_gia = auth.uid() AND loai_bai = 'RECIPE' AND trang_thai = 'PUBLIC'
    RETURNING ma_bai`);
  expect((await remove()).rows).toEqual([{ ma_bai: 1 }]);
  expect((await remove()).rows).toEqual([]);
  expect(await detail()).toBeNull();
  expect(await value('public.get_public_posts(1, 20)')).toEqual({ data: [], total: 0 });
  expect(await value('public.get_public_post_comments(1, 1, 20)')).toBeNull();
  for (const action of [
    "public.set_post_reaction(1, 'like'::text)",
    "public.create_post_comment(1, 'Test', NULL::bigint)",
    'public.share_public_post(1)'
  ]) {
    await db.exec('SAVEPOINT interaction');
    await expect(value(action)).rejects.toThrow('ERR_POST_NOT_FOUND');
    await db.exec('ROLLBACK TO interaction');
  }
});
