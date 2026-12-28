import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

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
    '20261210131208_secure_post_recipe_rpc.sql',
    '202612110001_post_comments_read_reply.sql',
    // Hai migration DB18 của Bảo: cần cột bai_dang.diem_danh_gia.
    '202612150001_db18_restaurants.sql',
    '202612170002_restaurant_review_score.sql',
    '20261220104123_post_reactions_like_only.sql',
    // GET /api/posts/:id và PUT bài REVIEW đọc bài đánh giá qua get_public_review.
    '20261222000200_be23_reviews.sql',
    '20261222000300_be24_post_edit_drafts.sql'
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

describe('sửa bài REVIEW trên schema thật', () => {
  // Sequence không quay lại khi ROLLBACK, nên id quán và bài lấy từ RETURNING chứ không đoán số.
  let REVIEW;
  let shops;
  let reviewInput;

  beforeEach(async () => {
    await identity('', 'postgres');
    shops = (await db.query(`
      INSERT INTO quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do)
        VALUES ('${owner}', 'Quán cũ', 'Địa chỉ 1', 10.1, 106.1), ('${owner}', 'Quán mới', 'Địa chỉ 2', 10.2, 106.2)
        RETURNING ma_quan`)).rows.map(row => row.ma_quan);
    REVIEW = (await db.query(`
      INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_quan, ma_mon_da_dung, tieu_de, noi_dung, diem_danh_gia, gia_da_tra, trang_thai)
        VALUES ('${owner}', 'REVIEW', $1, 1, 'Cũ', 'Nội dung cũ', 2, 30000, 'PUBLIC') RETURNING ma_bai`, [shops[0]])).rows[0].ma_bai;
    reviewInput = { title: 'Phở ngon', content: 'Nước dùng đậm.', restaurant: shops[1], dish: 2, rating: 4, price: 45000.25 };
    await identity(owner);
  });

  const update = (input = reviewInput, id = REVIEW) => value(
    'public.update_review_post($1, $2, $3, $4, $5, $6, $7)',
    [id, input.restaurant, input.rating, input.title, input.content, input.dish ?? null, input.price ?? null]
  );
  // Đọc cả dòng bằng quyền cao nhất, bỏ qua RLS.
  const stored = async (id = REVIEW) => {
    await identity('', 'postgres');
    return (await db.query('SELECT * FROM bai_dang WHERE ma_bai = $1', [id])).rows[0];
  };
  // RPC bị lỗi làm hỏng giao dịch của test nên quay lại savepoint trước khi đọc tiếp.
  const rejected = async (call, error) => {
    await db.exec('SAVEPOINT review_edit');
    await expect(call()).rejects.toThrow(error);
    await db.exec('ROLLBACK TO review_edit');
  };

  it('ghi đủ cột, đóng dấu sua_luc và trả đúng get_public_review', async () => {
    const result = await update();
    expect(result).toEqual(await value('public.get_public_review($1)', [REVIEW]));
    expect(result).toMatchObject({
      id: REVIEW, type: 'REVIEW', title: 'Phở ngon', content: 'Nước dùng đậm.', rating: 4,
      price_paid: 45000.25, restaurant: { id: shops[1] }, dish: { id: 2 }, edited_at: expect.any(String)
    });
    expect(await stored()).toMatchObject({
      tieu_de: 'Phở ngon', noi_dung: 'Nước dùng đậm.', diem_danh_gia: 4, ma_quan: shops[1],
      ma_mon_da_dung: 2, gia_da_tra: '45000.25'
    });
    expect(await value('(SELECT to_jsonb(sua_luc) FROM bai_dang WHERE ma_bai = $1)', [REVIEW]))
      .toBe(result.edited_at);
  });

  it('thay thế toàn bộ: bỏ món và giá thì thành NULL, điểm đổi được và không đụng bài RECIPE', async () => {
    expect(await update({ ...reviewInput, dish: null, price: null, rating: 1 }))
      .toMatchObject({ rating: 1, price_paid: null, dish: null });
    expect(await stored()).toMatchObject({ ma_mon_da_dung: null, gia_da_tra: null });
    expect((await stored(1)).tieu_de).toBe('Tên cũ');
  });

  it.each([
    ['rating', 0, 'ERR_RATING_INVALID'],
    ['rating', 6, 'ERR_RATING_INVALID'],
    ['rating', null, 'ERR_RATING_INVALID'],
    ['title', 'Ph', 'ERR_VALIDATION'],
    ['title', null, 'ERR_VALIDATION'],
    ['content', '   ', 'ERR_VALIDATION'],
    ['price', -1, 'ERR_VALIDATION'],
    ['price', 'NaN', 'ERR_VALIDATION'],
    ['restaurant', null, 'ERR_RESTAURANT_NOT_FOUND'],
    ['restaurant', 999999, 'ERR_RESTAURANT_NOT_FOUND'],
    ['dish', 999999, 'ERR_DISH_NOT_FOUND']
  ])('RPC từ chối %s = %j và không ghi gì', async (field, invalidValue, error) => {
    const before = await stored();
    await identity(owner);
    await rejected(() => update({ ...reviewInput, [field]: invalidValue }), error);
    expect(await stored()).toEqual(before);
  });

  it.each([
    ['quán', "UPDATE quan_an SET trang_thai = 'HIDDEN'", 'ERR_RESTAURANT_NOT_FOUND'],
    ['món', "UPDATE mon_an SET trang_thai = 'HIDDEN' WHERE ma_mon = 2", 'ERR_DISH_NOT_FOUND']
  ])('%s không ACTIVE bị từ chối', async (_label, hide, error) => {
    await identity('', 'postgres');
    await db.exec(hide);
    const before = await stored();
    await identity(owner);
    await rejected(() => update(), error);
    expect(await stored()).toEqual(before);
  });

  it('cột so_sao cũ không còn trong schema', async () => {
    await expect(db.query('UPDATE bai_dang SET so_sao = 3 WHERE ma_bai = $1', [REVIEW])).rejects.toMatchObject({ code: '42703' });
  });

  it('khách không có quyền EXECUTE', async () => {
    await identity('', 'anon');
    await expect(update()).rejects.toMatchObject({ code: '42501' });
  });

  it('thiếu người đăng nhập hoặc tài khoản bị khóa thì bị chặn trước khi khóa bài', async () => {
    await identity('', 'authenticated');
    await rejected(() => update(), 'ERR_UNAUTHORIZED');
    await identity('', 'postgres');
    await db.query("UPDATE nguoi_dung SET trang_thai = 'LOCKED' WHERE ma_nd = $1", [owner]);
    await identity(owner);
    await rejected(() => update(), 'ERR_FORBIDDEN');
    expect((await stored()).diem_danh_gia).toBe(2);
  });

  it('người khác và bài RECIPE bị từ chối', async () => {
    await identity(other);
    await rejected(() => update(), 'ERR_NOT_OWNER');
    await identity(owner);
    await rejected(() => update(reviewInput, 1), 'ERR_VALIDATION');
    expect((await stored()).diem_danh_gia).toBe(2);
  });

  it.each([
    ['HIDDEN', owner, 'ERR_NOT_EDITABLE'],
    ['HIDDEN', other, 'ERR_POST_NOT_FOUND'],
    ['DRAFT', owner, 'ERR_POST_NOT_FOUND'],
    ['DELETED', owner, 'ERR_POST_NOT_FOUND']
  ])('kiểm tra %s dưới khóa với %s', async (status, id, error) => {
    await identity('', 'postgres');
    await db.query('UPDATE bai_dang SET trang_thai = $1 WHERE ma_bai = $2', [status, REVIEW]);
    await identity(id);
    await rejected(() => update(), error);
    expect((await stored()).diem_danh_gia).toBe(2);
  });

  it('không cho người khác ghi qua RLS dù gửi ma_tac_gia khác', async () => {
    await identity(other);
    const { rows } = await db.query(
      'UPDATE bai_dang SET diem_danh_gia = 5 WHERE ma_bai = $1 RETURNING ma_bai', [REVIEW]);
    expect(rows).toEqual([]);
  });
});

// HTTP → service → schema thật; chỉ Supabase Auth và PostgREST là giả lập.
describe('PUT /api/posts/:id trả đúng cấu trúc GET /api/posts/:id', () => {
  const users = { owner, other };
  let app;

  // Mỗi lệnh chạy dưới đúng vai trò của token, trong savepoint để lỗi SQL không hỏng cả giao dịch.
  async function run(userId, text, args) {
    await db.exec('SAVEPOINT api');
    try {
      await identity(userId ?? '', userId ? 'authenticated' : 'anon');
      const { rows } = await db.query(text, args);
      await db.exec('RELEASE SAVEPOINT api');
      return { data: rows[0]?.data ?? null, error: null };
    } catch (error) {
      await db.exec('ROLLBACK TO SAVEPOINT api; RELEASE SAVEPOINT api');
      return { data: null, error: { code: error.code, message: error.message } };
    }
  }

  // Đủ cho những lời gọi của luồng này. to_jsonb cho ra JSON giống PostgREST (số, mốc thời gian).
  function pgClient(userId) {
    return {
      from(table) {
        let columns;
        const filters = [];
        const builder = {
          select(list) {
            // PostgREST nhúng cong_thuc(ma_mon) theo khóa ngoại ma_ct.
            columns = list.replace('cong_thuc(ma_mon)',
              "(SELECT jsonb_build_object('ma_mon', c.ma_mon) FROM cong_thuc c WHERE c.ma_ct = t.ma_ct) AS cong_thuc");
            return builder;
          },
          eq(column, filter) { filters.push([column, filter]); return builder; },
          maybeSingle() {
            const values = [];
            const where = filters.map(([column, filter]) => `${column} = $${values.push(filter)}`).join(' AND ');
            return run(userId, `SELECT to_jsonb(r) AS data FROM (SELECT ${columns} FROM ${table} t WHERE ${where}) r`, values);
          }
        };
        return builder;
      },
      rpc(name, params) {
        const args = Object.keys(params).map((key, i) => `${key} => $${i + 1}`).join(', ');
        const values = Object.values(params)
          .map(item => item !== null && typeof item === 'object' ? JSON.stringify(item) : item);
        return run(userId, `SELECT public.${name}(${args}) AS data`, values);
      }
    };
  }

  const as = (user, method, path) => request(app)[method](path).set('Authorization', `Bearer ${user}`);
  const read = async (id, user = 'owner') => (await as(user, 'get', `/api/posts/${id}`).expect(200)).body;
  const like = (id, user) => as(user, 'put', `/api/posts/${id}/reaction`).send({ value: 'like' }).expect(200);
  async function interact(id) {
    await like(id, 'owner');
    await like(id, 'other');
    for (const user of ['owner', 'other']) {
      await as(user, 'post', `/api/posts/${id}/comments`).send({ content: 'Ngon quá' }).expect(201);
    }
    await as('other', 'post', `/api/posts/${id}/share`).expect(200);
  }
  const counts = { like_count: 2, comment_count: 2, share_count: 1, my_reaction: 'like' };

  beforeEach(() => {
    vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
      ...pgClient(null),
      auth: { getUser: vi.fn(async token => ({ data: { user: { id: users[token] } }, error: null })) }
    });
    vi.spyOn(supabase, 'createUserClient').mockImplementation(token => pgClient(users[token]));
    app = createApp();
  });
  afterEach(() => vi.restoreAllMocks());

  describe('bài REVIEW', () => {
    let id;
    let shop;
    let body;

    beforeEach(async () => {
      await identity('', 'postgres');
      shop = (await db.query(`
        INSERT INTO quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do)
          VALUES ('${owner}', 'Quán phở', 'Địa chỉ', 10.1, 106.1) RETURNING ma_quan`)).rows[0].ma_quan;
      id = (await db.query(`
        INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_quan, ma_mon_da_dung, tieu_de, noi_dung, diem_danh_gia, gia_da_tra, trang_thai)
          VALUES ('${owner}', 'REVIEW', $1, 1, 'Bài cũ', 'Nội dung cũ', 2, 30000, 'PUBLIC') RETURNING ma_bai`, [shop])).rows[0].ma_bai;
      body = { restaurant_id: shop, dish_id: 2, rating: 4, title: 'Phở ngon', content: 'Nước dùng đậm.', price_paid: 45000.25 };
    });

    it('giữ số tương tác, my_reaction sau khi sửa và response khớp GET', async () => {
      await interact(id);
      const before = (await read(id)).data;
      expect(before).toMatchObject({ ...counts, edited_at: null });

      const response = await as('owner', 'put', `/api/posts/${id}`).send(body).expect(200);
      expect(response.body).toEqual(await read(id));
      expect(response.body.data).toEqual({
        ...before,
        title: body.title, content: body.content, rating: 4, price_paid: 45000.25,
        dish: { id: 2, name: 'Món khác' }, edited_at: expect.any(String)
      });
    });

    it('my_reaction theo người sửa: tác giả chưa thích thì null dù bài có lượt thích', async () => {
      await like(id, 'other');
      const response = await as('owner', 'put', `/api/posts/${id}`).send(body).expect(200);
      expect(response.body.data).toMatchObject({ like_count: 1, my_reaction: null });
      expect(response.body).toEqual(await read(id));
    });

    it.each([
      ['null', { dish_id: null }],
      ['không gửi', { dish_id: undefined }]
    ])('dish_id %s thì bỏ món, lưu null', async (_label, changes) => {
      const response = await as('owner', 'put', `/api/posts/${id}`).send({ ...body, ...changes }).expect(200);
      expect(response.body.data.dish).toBeNull();
      expect(response.body).toEqual(await read(id));
      await identity('', 'postgres');
      expect(await value('(SELECT ma_mon_da_dung FROM bai_dang WHERE ma_bai = ' + id + ')')).toBeNull();
    });

    // Lỗi xảy ra trong RPC, sau khi UPDATE đã chạm dòng bài. Trigger chỉ có trong test này (bị ROLLBACK
    // cùng giao dịch); sequence không hoàn tác nên chứng minh được UPDATE đã chạy.
    it.each([
      // Quán ngừng hoạt động ngay sau UPDATE: get_public_review trả NULL, RPC tự ném lỗi.
      ['không đọc lại được bài', "UPDATE public.quan_an SET trang_thai = 'DELETED' WHERE ma_quan = NEW.ma_quan;", 404],
      ['lỗi SQL sau khi ghi', "RAISE EXCEPTION 'TEST_AFTER_UPDATE';", 500]
    ])('%s thì hoàn tác toàn bộ lần sửa', async (_label, effect, status) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await identity('', 'postgres');
      const newShop = (await db.query(`
        INSERT INTO quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do)
          VALUES ('${owner}', 'Quán mới', 'Địa chỉ', 10.2, 106.2) RETURNING ma_quan`)).rows[0].ma_quan;
      await db.exec(`
        CREATE SEQUENCE test_update_hits;
        GRANT USAGE ON SEQUENCE test_update_hits TO anon, authenticated;
        CREATE FUNCTION test_fail_after_update() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM nextval('public.test_update_hits');
          ${effect}
          RETURN NEW;
        END $$;
        CREATE TRIGGER test_fail_after_update AFTER UPDATE ON public.bai_dang
          FOR EACH ROW EXECUTE FUNCTION test_fail_after_update();
      `);
      const snapshot = async () => {
        await identity('', 'postgres');
        return (await db.query(`
          SELECT tieu_de, noi_dung, diem_danh_gia, ma_quan, ma_mon_da_dung, gia_da_tra, sua_luc,
                 (SELECT trang_thai FROM quan_an q WHERE q.ma_quan = $2) AS quan_moi
          FROM bai_dang WHERE ma_bai = $1`, [id, newShop])).rows[0];
      };
      const before = await snapshot();

      await as('owner', 'put', `/api/posts/${id}`).send({ ...body, restaurant_id: newShop }).expect(status);

      const after = await snapshot();
      expect(await value('(SELECT is_called FROM test_update_hits)')).toBe(true);
      expect(after).toEqual(before);
      expect(before).toMatchObject({ tieu_de: 'Bài cũ', ma_quan: shop, sua_luc: null, quan_moi: 'ACTIVE' });
    });
  });

  it('bài RECIPE: response khớp GET, giữ số tương tác và my_reaction', async () => {
    await interact(1);
    const before = (await read(1)).data;

    const response = await as('owner', 'put', '/api/posts/1')
      .send({ dish_id: 1, title: 'Công thức mới', content: 'Nội dung mới', ingredients, steps })
      .expect(200);
    expect(response.body).toEqual(await read(1));
    expect(Object.keys(response.body.data).sort()).toEqual(Object.keys(before).sort());
    expect(response.body.data).toMatchObject({ ...counts, type: 'RECIPE', edited_at: expect.any(String) });
  });
});
