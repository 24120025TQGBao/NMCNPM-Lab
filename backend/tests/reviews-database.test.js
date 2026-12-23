// BE23 trên PostgreSQL thật (PGlite): baseline + DB18 + Like-only (20261220104123) + migration BE23 (20261222000200).
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const AUTHOR = '11111111-1111-4111-8111-111111111111';
const READER = '22222222-2222-4222-8222-222222222222';
const LOCKED = '33333333-3333-4333-8333-333333333333';

let db;
let shop;
let dish;
const file = name => readFile(new URL(`../../supabase/${name}`, import.meta.url), 'utf8');

async function as(role, id = AUTHOR) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
  await db.query("select set_config('request.jwt.claim.role', $1, false)", [role]);
  await db.exec(`set role ${role}`);
}

async function rejects(run, expected) {
  await db.exec('savepoint probe');
  await expect(run()).rejects.toMatchObject(expected);
  await db.exec('rollback to savepoint probe');
}

async function restaurant(name, status = 'ACTIVE') {
  const { rows } = await db.query(
    `insert into quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, trang_thai)
     values ($1, $2, 'Địa chỉ thử', 10, 106, $3) returning ma_quan`, [AUTHOR, name, status]);
  return rows[0].ma_quan;
}

async function review({ at = shop, score = 5, status = 'PUBLIC', type = 'REVIEW', by = AUTHOR, dishId = null,
  price = null, title = 'Tiêu đề', when = null } = {}) {
  const recipe = type === 'RECIPE';
  const { rows } = await db.query(
    `insert into bai_dang(ma_tac_gia, loai_bai, ma_ct, ma_quan, ma_mon_da_dung, tieu_de, noi_dung, gia_da_tra,
                          trang_thai, diem_danh_gia, tao_luc)
     values ($1, $2, $3, $4, $5, $6, 'Nội dung', $7, $8, $9, coalesce($10::timestamptz, now())) returning ma_bai`,
    [by, type, recipe ? 1 : null, recipe ? null : at, dishId, title, price, status, recipe ? null : score, when]);
  return rows[0].ma_bai;
}

const reviews = (id, limit = 20, offset = 0) =>
  db.query('select public.get_public_reviews($1, $2, $3) as v', [id, limit, offset]).then(r => r.rows[0].v);
const detail = id => db.query('select public.get_public_review($1) as v', [id]).then(r => r.rows[0].v);
const create = (args = {}) => {
  const a = { restaurant: shop, rating: 5, title: 'Ngon', content: 'Nước dùng ngọt', dish: null, price: null, ...args };
  return db.query('select public.create_review_post($1, $2, $3, $4, $5, $6) as v',
    [a.restaurant, a.rating, a.title, a.content, a.dish, a.price]).then(r => r.rows[0].v);
};

beforeAll(async () => {
  db = await PGlite.create({ extensions: { unaccent } });
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
    CREATE SCHEMA IF NOT EXISTS extensions;
  `);
  for (const name of [
    'migrations/202612100001_hosted_baseline.sql',
    'migrations/202612150001_db18_restaurants.sql',
    'migrations/202612170002_restaurant_review_score.sql',
    'migrations/20261220104123_post_reactions_like_only.sql',
    'migrations/20261222000200_be23_reviews.sql'
  ]) await db.exec(await file(name));
  await db.query('insert into auth.users(id) values ($1), ($2), ($3)', [AUTHOR, READER, LOCKED]);
  await db.query(
    `insert into nguoi_dung(ma_nd, ten_hien_thi, vai_tro, trang_thai)
     values ($1, 'Minh', 'USER', 'ACTIVE'), ($2, 'Lan', 'USER', 'ACTIVE'), ($3, 'Khóa', 'USER', 'LOCKED')`,
    [AUTHOR, READER, LOCKED]);
  await db.exec("insert into mon_an(ten_mon) values ('Phở bò'), ('Món cũ')");
  await db.exec("update mon_an set trang_thai = 'HIDDEN' where ten_mon = 'Món cũ'");
  await db.exec("insert into cong_thuc(ma_mon, ma_nguoi_tao, ten_ct) values (1, '" + AUTHOR + "', 'CT')");
}, 60000);

beforeEach(async () => {
  await db.exec('begin');
  shop = await restaurant('Phở Hòa');
  dish = 1;
});
afterEach(async () => {
  await db.exec('reset role');
  await db.exec('rollback');
});
afterAll(() => db?.close());

describe('get_public_reviews — rating tính ngay trong RPC', () => {
  it('summary chỉ tính bài REVIEW, PUBLIC, có diem_danh_gia của đúng quán', async () => {
    const other = await restaurant('Quán khác');
    for (const score of [5, 4, 4]) await review({ score });
    await review({ score: null });
    await review({ score: 1, status: 'HIDDEN' });
    await review({ score: 1, status: 'DELETED' });
    await review({ score: 1, status: 'DRAFT' });
    await review({ type: 'RECIPE' });
    await review({ at: other, score: 1 });
    const result = await reviews(shop);
    expect(result.summary).toEqual({ average: 4.3, count: 3, distribution: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 } });
    expect(result.total).toBe(4);
    expect(result.data).toHaveLength(4);
  });

  it('chưa có điểm nào thì average null và count 0', async () => {
    expect((await reviews(shop)).summary).toEqual({ average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    await review({ score: null });
    expect((await reviews(shop)).summary).toMatchObject({ average: null, count: 0 });
  });

  it('làm tròn 1 chữ số', async () => {
    for (const score of [5, 5, 4]) await review({ score });
    expect((await reviews(shop)).summary.average).toBe(4.7);
  });

  it('mỗi bài đúng shape mục 10.7, không có restaurant, không lộ email', async () => {
    const id = await review({ score: 5, dishId: dish, price: 65000, title: 'Ngon' });
    const { data } = await reviews(shop);
    expect(data).toEqual([{
      id, title: 'Ngon', content: 'Nội dung', rating: 5, price_paid: 65000,
      dish: { id: 1, name: 'Phở bò' }, author: { id: AUTHOR, display_name: 'Minh' },
      like_count: 0, comment_count: 0, created_at: expect.any(String), edited_at: null
    }]);
    expect(Object.keys(data[0].author)).toEqual(['id', 'display_name']);
  });

  it('bài không kèm món trả dish null', async () => {
    await review({ dishId: null });
    expect((await reviews(shop)).data[0].dish).toBeNull();
  });

  it('đếm lượt thích và bình luận PUBLIC', async () => {
    const id = await review();
    await db.query('insert into cam_xuc(ma_nd, ma_bai) values ($1, $3), ($2, $3)', [AUTHOR, READER, id]);
    await db.query("insert into binh_luan(ma_bai, ma_tac_gia, noi_dung, trang_thai) values ($1, $2, 'Hay', 'PUBLIC'), ($1, $2, 'Ẩn', 'HIDDEN')", [id, READER]);
    expect((await reviews(shop)).data[0]).toMatchObject({ like_count: 2, comment_count: 1 });
  });

  it('mới nhất trước và phân trang bằng limit/offset', async () => {
    const old = await review({ when: '2026-12-01T00:00:00Z' });
    const mid = await review({ when: '2026-12-02T00:00:00Z' });
    const recent = await review({ when: '2026-12-03T00:00:00Z' });
    expect((await reviews(shop)).data.map(r => r.id)).toEqual([recent, mid, old]);
    const page2 = await reviews(shop, 2, 2);
    expect(page2.data.map(r => r.id)).toEqual([old]);
    expect(page2.total).toBe(3);
    expect((await reviews(shop, 1000, -5)).data).toHaveLength(3);
  });

  it('quán không ACTIVE hoặc không tồn tại trả NULL', async () => {
    const hidden = await restaurant('Quán ẩn', 'HIDDEN');
    const deleted = await restaurant('Quán xóa', 'DELETED');
    await review({ at: hidden });
    for (const id of [hidden, deleted, 99999]) expect(await reviews(id)).toBeNull();
  });

  it('chế độ bảng tin (NULL): mọi quán ACTIVE, kèm restaurant, loại quán không ACTIVE, summary null', async () => {
    const hidden = await restaurant('Quán ẩn', 'HIDDEN');
    const a = await review({ title: 'A' });
    await review({ at: hidden });
    const result = await reviews(null);
    expect(result.summary).toBeNull();
    expect(result.total).toBe(1);
    expect(result.data).toEqual([expect.objectContaining({ id: a, restaurant: { id: shop, name: 'Phở Hòa' } })]);
  });

  it('mỗi item của bảng tin chung có type REVIEW', async () => {
    const other = await restaurant('Quán khác');
    await review({ dishId: dish });
    await review({ score: null });
    await review({ at: other, by: READER });
    const { data } = await reviews(null);
    expect(data.map(item => item.type)).toEqual(['REVIEW', 'REVIEW', 'REVIEW']);
  });

  it('quán bị ẩn rồi thì bài cũ biến mất khỏi danh sách', async () => {
    await review();
    await db.query("update quan_an set trang_thai = 'HIDDEN' where ma_quan = $1", [shop]);
    expect(await reviews(shop)).toBeNull();
    expect((await reviews(null)).data).toEqual([]);
  });

  it('khách (anon) đọc được', async () => {
    await review();
    await as('anon', null);
    expect((await reviews(shop)).data).toHaveLength(1);
  });
});

describe('get_public_review', () => {
  it('trả chi tiết có type, restaurant, my_reaction của người gọi', async () => {
    const id = await review({ score: 4, dishId: dish, price: 50000 });
    await db.query('insert into cam_xuc(ma_nd, ma_bai) values ($1, $2)', [READER, id]);
    await as('authenticated', READER);
    const liked = await detail(id);
    expect(liked).not.toHaveProperty('dislike_count');
    expect(liked).toMatchObject({
      id, type: 'REVIEW', rating: 4, price_paid: 50000, edited_at: null, my_reaction: 'like',
      restaurant: { id: shop, name: 'Phở Hòa' }, dish: { id: 1, name: 'Phở bò' },
      author: { id: AUTHOR, display_name: 'Minh' }, like_count: 1, comment_count: 0, share_count: 0
    });
    await as('authenticated', AUTHOR);
    expect((await detail(id)).my_reaction).toBeNull();
  });

  it('trả NULL cho bài HIDDEN, DELETED, DRAFT, RECIPE, quán không ACTIVE hoặc không tồn tại', async () => {
    const hiddenShop = await restaurant('Quán ẩn', 'HIDDEN');
    const ids = [
      await review({ status: 'HIDDEN' }), await review({ status: 'DELETED' }), await review({ status: 'DRAFT' }),
      await review({ type: 'RECIPE' }), await review({ at: hiddenShop }), 99999
    ];
    for (const id of ids) expect(await detail(id)).toBeNull();
  });

  it('khách đọc được', async () => {
    const id = await review();
    await as('anon', null);
    expect(await detail(id)).toMatchObject({ id, my_reaction: null });
  });
});

describe('create_review_post', () => {
  it('tạo bài REVIEW PUBLIC cho người gọi và trả shape mục 10.6', async () => {
    await as('authenticated', AUTHOR);
    const result = await create({ dish, price: 65000, title: 'Phở ngon', content: 'Nước dùng ngọt' });
    expect(result).toEqual({
      id: expect.any(Number), type: 'REVIEW', title: 'Phở ngon', content: 'Nước dùng ngọt', rating: 5,
      price_paid: 65000, restaurant: { id: shop, name: 'Phở Hòa' }, dish: { id: 1, name: 'Phở bò' },
      author: { id: AUTHOR, display_name: 'Minh' }, created_at: expect.any(String), edited_at: null
    });
    await db.exec('reset role');
    const { rows } = await db.query('select * from bai_dang where ma_bai = $1', [result.id]);
    expect(rows[0]).toMatchObject({
      ma_tac_gia: AUTHOR, loai_bai: 'REVIEW', trang_thai: 'PUBLIC', ma_quan: shop, ma_ct: null, diem_danh_gia: 5
    });
  });

  it('món và giá là tùy chọn; được viết nhiều bài cho cùng một quán', async () => {
    await as('authenticated', AUTHOR);
    const a = await create({ rating: 3 });
    const b = await create({ rating: 4 });
    expect(a.dish).toBeNull();
    expect(a.price_paid).toBeNull();
    expect(a.id).not.toBe(b.id);
  });

  it('bài mới vào rating của quán ngay', async () => {
    await as('authenticated', AUTHOR);
    await create({ rating: 5 });
    await create({ rating: 2 });
    expect((await reviews(shop)).summary).toMatchObject({ average: 3.5, count: 2 });
  });

  it.each([[0], [6], [null], [-1]])('từ chối rating %s', async rating => {
    await as('authenticated', AUTHOR);
    await rejects(() => create({ rating }), { message: expect.stringContaining('ERR_RATING_INVALID') });
  });

  it('từ chối quán không ACTIVE hoặc không tồn tại', async () => {
    const hidden = await restaurant('Quán ẩn', 'HIDDEN');
    const deleted = await restaurant('Quán xóa', 'DELETED');
    await as('authenticated', AUTHOR);
    for (const id of [hidden, deleted, 99999, null]) {
      await rejects(() => create({ restaurant: id }), { message: expect.stringContaining('ERR_RESTAURANT_NOT_FOUND') });
    }
  });

  it('từ chối món không ACTIVE hoặc không tồn tại', async () => {
    await as('authenticated', AUTHOR);
    for (const id of [2, 99999]) {
      await rejects(() => create({ dish: id }), { message: expect.stringContaining('ERR_DISH_NOT_FOUND') });
    }
  });

  it('từ chối tài khoản bị khóa, và khách không gọi được', async () => {
    await as('authenticated', LOCKED);
    await rejects(() => create(), { message: expect.stringContaining('ERR_FORBIDDEN') });
    await as('anon', null);
    await rejects(() => create(), { code: '42501' });
  });

  it('giá âm bị CHECK của bai_dang chặn, không tạo bài dở', async () => {
    await as('authenticated', AUTHOR);
    await rejects(() => create({ price: -1 }), { code: '23514' });
    await db.exec('reset role');
    expect((await db.query("select count(*)::int as n from bai_dang where loai_bai = 'REVIEW'")).rows[0].n).toBe(0);
  });

  it('người đăng lấy từ token, không có tham số tác giả', async () => {
    await as('authenticated', READER);
    expect((await create()).author).toEqual({ id: READER, display_name: 'Lan' });
  });
});
