import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as supabase from '../src/lib/supabase.js';

// Toàn bộ luồng HTTP → service → RPC chạy trên schema thật (baseline và các migration) trong PGlite,
// với RLS, trigger guard_write và các CHECK của DB18. Chỉ có Supabase Auth và PostgREST là giả lập.
const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const locked = '33333333-3333-4333-8333-333333333333';
const noProfile = '44444444-4444-4444-8444-444444444444';
const users = { owner, other, locked, 'no-profile': noProfile };
const sql = file => readFile(new URL('../../supabase/' + file, import.meta.url), 'utf8');
let db;

async function identity(id, role = 'authenticated') {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [id]);
  await db.exec('SET LOCAL ROLE ' + role);
}

// Truy vấn với quyền cao nhất để kiểm tra dữ liệu thật, bỏ qua RLS.
async function admin(text, args = []) {
  await identity('', 'postgres');
  return (await db.query(text, args)).rows;
}

// Mỗi lệnh chạy trong savepoint để một lỗi SQL không làm hỏng cả giao dịch của test.
async function asUser(userId, text, args = []) {
  await db.exec('SAVEPOINT as_user');
  try {
    await identity(userId ?? '', userId ? 'authenticated' : 'anon');
    const result = await db.query(text, args);
    await db.exec('RELEASE SAVEPOINT as_user');
    return result;
  } catch (error) {
    await db.exec('ROLLBACK TO SAVEPOINT as_user');
    await db.exec('RELEASE SAVEPOINT as_user');
    throw error;
  }
}

const toError = error => ({ code: error.code, message: error.message });

// Thay thế vừa đủ cho supabase-js: những lời gọi from(...) và rpc(...) mà các service đang dùng.
function pgClient(userId) {
  return {
    from(table) {
      const query = { columns: '*', filters: [], row: null };
      const run = async single => {
        const values = [];
        const where = query.filters.map(([column, operator, value]) => {
          values.push(value);
          return `${column} ${operator} $${values.length}`;
        });
        let text;
        if (query.row) {
          const keys = Object.keys(query.row);
          text = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(', ')})
            RETURNING ${query.columns}`;
          values.push(...keys.map(key => query.row[key]));
        } else {
          text = `SELECT ${query.columns} FROM ${table}${where.length ? ' WHERE ' + where.join(' AND ') : ''} LIMIT 2`;
        }
        try {
          const { rows } = await asUser(userId, text, values);
          if (single && rows.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'no row' } };
          return { data: rows[0] ?? null, error: null };
        } catch (error) {
          return { data: null, error: toError(error) };
        }
      };
      const builder = {
        select(columns = '*') { query.columns = columns; return builder; },
        insert(row) { query.row = row; return builder; },
        eq(column, value) { query.filters.push([column, '=', value]); return builder; },
        neq(column, value) { query.filters.push([column, '<>', value]); return builder; },
        maybeSingle: () => run(false),
        single: () => run(true)
      };
      return builder;
    },
    async rpc(name, params) {
      const keys = Object.keys(params);
      const args = keys.map((key, i) => `${key} => $${i + 1}`).join(', ');
      const values = keys.map(key => params[key] !== null && typeof params[key] === 'object'
        ? JSON.stringify(params[key]) : params[key]);
      try {
        const { rows } = await asUser(userId, `SELECT public.${name}(${args}) AS data`, values);
        return { data: rows[0].data, error: null };
      } catch (error) {
        return { data: null, error: toError(error) };
      }
    }
  };
}

const value = async (expression, args = []) => (await admin('SELECT ' + expression + ' AS value', args))[0].value;
const countPosts = () => value('(SELECT count(*) FROM bai_dang)::int');
const countRecipes = () => value('(SELECT count(*) FROM cong_thuc)::int');

const completeRecipe = {
  dish_id: 1,
  title: 'Cơm chiên trứng',
  content: 'Cơm nguội chiên với trứng.',
  ingredients: [
    { ingredient_id: 1, role: 'PRIMARY', quantity: 200, unit: 'g' },
    { name: 'Trứng gà', role: 'SECONDARY' }
  ],
  steps: [{ content: 'Đánh trứng' }, { content: 'Chiên cơm' }]
};

let app;
const as = (user, method, path) => {
  const call = request(app)[method](path);
  return user ? call.set('Authorization', `Bearer ${user}`) : call;
};
const createDraft = async (data, user = 'owner') =>
  (await as(user, 'post', '/api/drafts').send({ data })).body.data;
const notFound = response => expect(response).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } });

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
    // Ba migration DB18 của Bảo.
    '202612150001_db18_restaurants.sql',
    '202612170002_restaurant_review_score.sql',
    '202612200001_draft_post_constraints.sql',
    // Schema Like-only, rồi RPC bài đánh giá: GET /api/posts/:id gọi get_public_review khi không phải RECIPE.
    '20261220104123_post_reactions_like_only.sql',
    '20261222000200_be23_reviews.sql',
    '20261222000300_be24_post_edit_drafts.sql'
  ]) {
    await db.exec(await sql('migrations/' + file));
  }
  await db.exec(`
    INSERT INTO auth.users(id) VALUES ('${owner}'), ('${other}'), ('${locked}'), ('${noProfile}');
    INSERT INTO nguoi_dung(ma_nd, ten_hien_thi) VALUES ('${owner}', 'Minh'), ('${other}', 'Lan');
    INSERT INTO nguoi_dung(ma_nd, ten_hien_thi, trang_thai) VALUES ('${locked}', 'Bị khóa', 'LOCKED');
    INSERT INTO mon_an(ten_mon) VALUES ('Cơm chiên');
    INSERT INTO cong_thuc(ma_mon, ma_nguoi_tao, ten_ct) VALUES (1, '${owner}', 'Công thức công khai');
    INSERT INTO nguyen_lieu(ten_nl) VALUES ('Gạo');
    INSERT INTO ct_nguyen_lieu(ma_ct, ma_nl, vai_tro_nl) VALUES (1, 1, 'PRIMARY');
    INSERT INTO buoc_cong_thuc(ma_ct, stt, noi_dung) VALUES (1, 1, 'Vo gạo');
    INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
      VALUES ('${owner}', 'RECIPE', 1, 'Bài công khai', 'Nội dung', 'PUBLIC');
  `);
}, 30000);

beforeEach(async () => {
  await db.exec('BEGIN');
  vi.spyOn(supabase, 'getAnonClient').mockReturnValue({
    ...pgClient(null),
    auth: {
      getUser: vi.fn(async token => users[token]
        ? { data: { user: { id: users[token] } }, error: null }
        : { data: { user: null }, error: { message: 'invalid' } })
    }
  });
  vi.spyOn(supabase, 'createUserClient').mockImplementation(token => pgClient(users[token]));
  app = createApp();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.exec('ROLLBACK');
});
afterAll(async () => { await db?.close(); });

describe('xóa mềm nháp chưa có ma_ct', () => {
  it('DELETE /api/drafts/:id trả 204, đánh dấu DELETED và nháp rời khỏi danh sách', async () => {
    const draft = await createDraft({});
    expect(await as('owner', 'delete', `/api/drafts/${draft.id}`)).toMatchObject({ status: 204 });

    expect(await admin('SELECT trang_thai, ma_ct, tieu_de, noi_dung FROM bai_dang WHERE ma_bai = $1', [draft.id]))
      .toEqual([{ trang_thai: 'DELETED', ma_ct: null, tieu_de: null, noi_dung: null }]);
    notFound(await as('owner', 'get', `/api/drafts/${draft.id}`));
    expect((await as('owner', 'get', '/api/me/drafts')).body).toEqual({
      data: [], meta: { page: 1, limit: 20, total: 0 }
    });
    notFound(await as('owner', 'delete', `/api/drafts/${draft.id}`));
  });

  it('cũng xóa mềm được nháp đã có tiêu đề và nội dung', async () => {
    const draft = await createDraft(completeRecipe);
    await as('owner', 'delete', `/api/drafts/${draft.id}`).expect(204);
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft.id])).toBe('DELETED');
  });

  it('ca lỗi 23514 cũ: nháp đã có tiêu đề và nội dung nhưng chưa có ma_ct vẫn xóa mềm được bằng UPDATE trực tiếp', async () => {
    const [{ ma_bai: id }] = await admin(`INSERT INTO bai_dang(ma_tac_gia, loai_bai, tieu_de, noi_dung, trang_thai)
      VALUES ('${owner}', 'RECIPE', 'Có tiêu đề', 'Có nội dung', 'DRAFT') RETURNING ma_bai`);
    const { rows } = await asUser(owner, `UPDATE bai_dang SET trang_thai = 'DELETED'
      WHERE ma_bai = $1 AND ma_tac_gia = auth.uid() RETURNING ma_bai`, [id]);
    expect(rows).toEqual([{ ma_bai: id }]);
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [id])).toBe('DELETED');
  });

  it('DB18 chỉ nới cho nháp: bài PUBLIC vẫn bắt buộc tiêu đề, nội dung và công thức', async () => {
    await identity('', 'postgres');
    for (const [columns, values] of [
      ['ma_ct, tieu_de, noi_dung', '1, NULL, \'x\''],
      ['ma_ct, tieu_de, noi_dung', '1, \'x\', NULL'],
      ['ma_ct, tieu_de, noi_dung', '1, \'  \', \'x\''],
      ['tieu_de, noi_dung', '\'x\', \'x\'']
    ]) {
      await db.exec('SAVEPOINT strict');
      await expect(db.query(`INSERT INTO bai_dang(ma_tac_gia, loai_bai, ${columns}, trang_thai)
        VALUES ('${owner}', 'RECIPE', ${values}, 'PUBLIC')`)).rejects.toMatchObject({ code: '23514' });
      await db.exec('ROLLBACK TO SAVEPOINT strict');
    }
  });
});

describe('tạo, danh sách, xem và sửa', () => {
  it('POST /api/drafts lưu dữ liệu đã làm sạch, không ghi tiêu đề giả và lấy tác giả từ token', async () => {
    const response = await as('owner', 'post', '/api/drafts').send({
      type: 'RECIPE',
      data: { title: ' <b>Phở</b> ', dish_id: 1, author_id: other, ingredients: [{ name: 'Hành', role: 'SECONDARY' }] }
    });
    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body.data).toEqual({
      id: expect.any(Number), type: 'RECIPE', updated_at: expect.any(String),
      data: { title: 'Phở', dish_id: 1, ingredients: [{ name: 'Hành', role: 'SECONDARY' }] }
    });
    expect(await admin(`SELECT ma_tac_gia, loai_bai, trang_thai, ma_ct, tieu_de, noi_dung
      FROM bai_dang WHERE ma_bai = $1`, [response.body.data.id])).toEqual([
      { ma_tac_gia: owner, loai_bai: 'RECIPE', trang_thai: 'DRAFT', ma_ct: null, tieu_de: null, noi_dung: null }
    ]);
  });

  it('GET /api/drafts/:id trả đúng nháp của tác giả', async () => {
    const draft = await createDraft({ title: 'Nháp' });
    expect((await as('owner', 'get', `/api/drafts/${draft.id}`).expect(200)).body).toEqual({ data: draft });
  });

  it('PUT thay toàn bộ data và đẩy nháp lên đầu danh sách', async () => {
    const older = await createDraft({ title: 'Cũ' });
    const newer = await createDraft({ title: 'Mới' });
    const list = async () => (await as('owner', 'get', '/api/me/drafts')).body;
    expect((await list()).data.map(item => item.id)).toEqual([newer.id, older.id]);

    const updated = (await as('owner', 'put', `/api/drafts/${older.id}`)
      .send({ data: { dish_id: 1 } }).expect(200)).body.data;
    expect(updated.data).toEqual({ dish_id: 1 });
    expect(new Date(updated.updated_at) > new Date(older.updated_at)).toBe(true);
    const after = await list();
    expect(after.data.map(item => item.id)).toEqual([older.id, newer.id]);
    expect(after.meta).toEqual({ page: 1, limit: 20, total: 2 });
    expect((await as('owner', 'get', '/api/me/drafts?page=2&limit=1')).body).toMatchObject({
      data: [{ id: newer.id }], meta: { page: 2, limit: 1, total: 2 }
    });
  });

  it('total chỉ đếm nháp xem được: bài DRAFT thiếu dòng ban_nhap_cong_thuc không làm thừa trang', async () => {
    const visible = [];
    for (const title of ['Một', 'Hai', 'Ba']) visible.push((await createDraft({ title })).id);
    const [{ ma_bai: orphan }] = await admin(`INSERT INTO bai_dang(ma_tac_gia, loai_bai, trang_thai)
      VALUES ('${owner}', 'RECIPE', 'DRAFT') RETURNING ma_bai`);

    const seen = [];
    for (const page of [1, 2]) {
      const { body } = await as('owner', 'get', `/api/me/drafts?page=${page}&limit=2`).expect(200);
      expect(body.meta).toEqual({ page, limit: 2, total: 3 });
      seen.push(...body.data.map(item => item.id));
    }
    expect(seen).toEqual(visible.toReversed());
    expect(seen).not.toContain(orphan);
    expect((await as('owner', 'get', '/api/me/drafts?page=3&limit=2')).body)
      .toEqual({ data: [], meta: { page: 3, limit: 2, total: 3 } });
  });

  it('danh sách chỉ có nháp của mình, không lẫn bài công khai, bài đã xóa hay nháp người khác', async () => {
    const mine = await createDraft({ title: 'Của tôi' });
    const theirs = await createDraft({ title: 'Của người khác' }, 'other');
    const deleted = await createDraft({ title: 'Đã xóa' });
    await as('owner', 'delete', `/api/drafts/${deleted.id}`).expect(204);
    expect((await as('owner', 'get', '/api/me/drafts')).body.data.map(item => item.id)).toEqual([mine.id]);
    expect((await as('other', 'get', '/api/me/drafts')).body.data.map(item => item.id)).toEqual([theirs.id]);
  });
});

describe('nháp của người khác và đối tượng không phải nháp', () => {
  it.each([
    ['get', ''], ['put', ''], ['delete', ''], ['post', '/publish']
  ])('%s %s trả 404 và không đổi nháp', async (method, suffix) => {
    const draft = await createDraft(completeRecipe);
    const before = await admin('SELECT * FROM bai_dang WHERE ma_bai = $1', [draft.id]);
    const call = as('other', method, `/api/drafts/${draft.id}${suffix}`);
    notFound(method === 'put' ? await call.send({ data: { title: 'Chiếm nháp' } }) : await call);
    expect(await admin('SELECT * FROM bai_dang WHERE ma_bai = $1', [draft.id])).toEqual(before);
    expect(await value('(SELECT du_lieu->>\'title\' FROM ban_nhap_cong_thuc WHERE ma_bai = $1)', [draft.id]))
      .toBe(completeRecipe.title);
  });

  it('bài công khai và bài REVIEW không dùng được qua /api/drafts, nhất là DELETE', async () => {
    await admin(`INSERT INTO quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do)
      VALUES ('${owner}', 'Quán', 'Địa chỉ', 10.1, 106.1)`);
    const [{ ma_bai: review }] = await admin(`INSERT INTO bai_dang(ma_tac_gia, loai_bai, ma_quan, tieu_de, noi_dung, diem_danh_gia, trang_thai)
      VALUES ('${owner}', 'REVIEW', (SELECT max(ma_quan) FROM quan_an), 'Đánh giá', 'Ngon', 5, 'PUBLIC') RETURNING ma_bai`);
    const [{ ma_bai: published }] = await admin('SELECT min(ma_bai) AS ma_bai FROM bai_dang WHERE loai_bai = \'RECIPE\'');
    const before = await admin('SELECT ma_bai, trang_thai FROM bai_dang ORDER BY ma_bai');
    for (const id of [published, review]) {
      notFound(await as('owner', 'get', `/api/drafts/${id}`));
      notFound(await as('owner', 'put', `/api/drafts/${id}`).send({ data: {} }));
      notFound(await as('owner', 'delete', `/api/drafts/${id}`));
      notFound(await as('owner', 'post', `/api/drafts/${id}/publish`));
    }
    expect(await admin('SELECT ma_bai, trang_thai FROM bai_dang ORDER BY ma_bai')).toEqual(before);
  });

  it('nháp đã đăng và đã xóa không sửa hay đăng lại được', async () => {
    const draft = await createDraft(completeRecipe);
    await as('owner', 'post', `/api/drafts/${draft.id}/publish`).expect(201);
    notFound(await as('owner', 'put', `/api/drafts/${draft.id}`).send({ data: {} }));
    notFound(await as('owner', 'post', `/api/drafts/${draft.id}/publish`));
    expect(await value('(SELECT count(*) FROM bai_dang WHERE tieu_de = $1)::int', [completeRecipe.title])).toBe(1);
  });
});

describe('nháp không lọt ra phần công khai', () => {
  it('không có trong bảng tin, chi tiết, bình luận, cảm xúc, bình luận mới hay chia sẻ', async () => {
    const draft = await createDraft(completeRecipe);
    const feed = (await as(null, 'get', '/api/posts').expect(200)).body;
    expect(feed.meta.total).toBe(1);
    expect(feed.data.map(item => item.title)).toEqual(['Bài công khai']);

    for (const user of [null, 'owner', 'other']) {
      notFound(await as(user, 'get', `/api/posts/${draft.id}`));
    }
    notFound(await as(null, 'get', `/api/posts/${draft.id}/comments`));

    for (const [user, action] of [
      ['owner', `public.set_post_reaction(${draft.id}, 'like'::text)`],
      ['owner', `public.create_post_comment(${draft.id}, 'Xin chào', NULL::bigint)`],
      ['owner', `public.share_public_post(${draft.id})`],
      ['other', `public.set_post_reaction(${draft.id}, 'like'::text)`]
    ]) {
      await expect(asUser(users[user], `SELECT ${action}`)).rejects.toThrow('ERR_POST_NOT_FOUND');
    }
    expect(await admin('SELECT (SELECT count(*) FROM cam_xuc)::int AS a, (SELECT count(*) FROM binh_luan)::int AS b, (SELECT count(*) FROM luot_chia_se)::int AS c'))
      .toEqual([{ a: 0, b: 0, c: 0 }]);
  });

  it('nháp bị xóa mềm cũng không xuất hiện', async () => {
    const draft = await createDraft({});
    await as('owner', 'delete', `/api/drafts/${draft.id}`).expect(204);
    expect((await as(null, 'get', '/api/posts')).body.meta.total).toBe(1);
    notFound(await as('owner', 'get', `/api/posts/${draft.id}`));
  });

  it('RLS cho tác giả thấy dòng nháp của mình nhưng ẩn với người khác và khách', async () => {
    const draft = await createDraft({ title: 'Riêng tư' });
    const read = userId => asUser(userId, 'SELECT ma_bai FROM bai_dang WHERE ma_bai = $1', [draft.id]);
    expect((await read(owner)).rows).toHaveLength(1);
    expect((await read(other)).rows).toHaveLength(0);
    expect((await read(null)).rows).toHaveLength(0);
    expect((await asUser(other, 'SELECT du_lieu FROM ban_nhap_cong_thuc WHERE ma_bai = $1', [draft.id])).rows).toHaveLength(0);
  });
});

describe('không báo cáo được nháp', () => {
  const report = (user, target) =>
    as(user, 'post', '/api/reports').send({ target_type: 'POST', target_id: target, reason: 'Spam' });

  it('trả 404 cho cả người khác lẫn chính tác giả và không tạo bản ghi bao_cao', async () => {
    const draft = await createDraft(completeRecipe);
    notFound(await report('other', draft.id));
    notFound(await report('owner', draft.id));
    expect(await value('(SELECT count(*) FROM bao_cao)::int')).toBe(0);
  });

  it('nháp đã xóa mềm cũng trả 404', async () => {
    const draft = await createDraft({});
    await as('owner', 'delete', `/api/drafts/${draft.id}`).expect(204);
    notFound(await report('other', draft.id));
    expect(await value('(SELECT count(*) FROM bao_cao)::int')).toBe(0);
  });

  it('đối chứng: bài công khai vẫn báo cáo được', async () => {
    const [{ ma_bai: published }] = await admin('SELECT min(ma_bai) AS ma_bai FROM bai_dang');
    expect((await report('other', published)).status).toBe(201);
  });
});

describe('đăng nháp', () => {
  it('đăng đủ trường: 201 cấu trúc như POST /api/posts, bài mới công khai, nháp chuyển DELETED', async () => {
    const draft = await createDraft(completeRecipe);
    const before = { posts: await countPosts(), recipes: await countRecipes() };
    const response = await as('owner', 'post', `/api/drafts/${draft.id}/publish`);
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      id: expect.any(Number), title: completeRecipe.title, content: completeRecipe.content,
      created_at: expect.any(String),
      dish: { id: 1, name: 'Cơm chiên' }, author: { id: owner, display_name: 'Minh' },
      ingredients: expect.arrayContaining([
        expect.objectContaining({ ingredient_id: 1, name: 'Gạo', quantity: 200, unit: 'g', role: 'PRIMARY' }),
        expect.objectContaining({ name: 'Trứng gà', role: 'SECONDARY' })
      ]),
      steps: [{ order: 1, content: 'Đánh trứng' }, { order: 2, content: 'Chiên cơm' }]
    });
    const postId = response.body.data.id;
    expect(postId).not.toBe(draft.id);
    expect(await countPosts()).toBe(before.posts + 1);
    expect(await countRecipes()).toBe(before.recipes + 1);
    expect(await admin('SELECT ma_bai, trang_thai FROM bai_dang WHERE ma_bai IN ($1, $2) ORDER BY ma_bai', [draft.id, postId]))
      .toEqual([{ ma_bai: draft.id, trang_thai: 'DELETED' }, { ma_bai: postId, trang_thai: 'PUBLIC' }]);

    expect((await as(null, 'get', '/api/posts')).body.meta.total).toBe(2);
    expect((await as(null, 'get', `/api/posts/${postId}`).expect(200)).body.data.title).toBe(completeRecipe.title);
    notFound(await as('owner', 'get', `/api/drafts/${draft.id}`));
    expect((await as('owner', 'get', '/api/me/drafts')).body.data).toEqual([]);
  });

  it('thiếu content thì dùng tiêu đề, giống đăng bài thường', async () => {
    const draft = await createDraft({ ...completeRecipe, content: undefined });
    const { body } = await as('owner', 'post', `/api/drafts/${draft.id}/publish`).expect(201);
    expect(body.data.content).toBe(completeRecipe.title);
  });

  it.each([
    ['nháp rỗng', {}, ['dish_id', 'title', 'ingredients', 'steps']],
    ['thiếu món', { ...completeRecipe, dish_id: undefined }, ['dish_id']],
    ['thiếu tiêu đề', { ...completeRecipe, title: undefined }, ['title']],
    ['tiêu đề quá ngắn', { ...completeRecipe, title: 'Ph' }, ['title']],
    ['tiêu đề để trống', { ...completeRecipe, title: '' }, ['title']],
    ['thiếu nguyên liệu', { ...completeRecipe, ingredients: undefined }, ['ingredients']],
    ['nguyên liệu rỗng', { ...completeRecipe, ingredients: [] }, ['ingredients']],
    ['thiếu bước', { ...completeRecipe, steps: undefined }, ['steps']],
    ['bước rỗng', { ...completeRecipe, steps: [{ content: '' }] }, ['steps[0].content']],
    ['nguyên liệu không có id lẫn tên', { ...completeRecipe, ingredients: [{ role: 'PRIMARY' }] }, ['ingredients[0].name']]
  ])('%s: 400 VALIDATION_ERROR, nháp giữ nguyên và không tạo bài hay công thức', async (_name, data, fields) => {
    const draft = await createDraft(data);
    const before = { posts: await countPosts(), recipes: await countRecipes() };
    const response = await as('owner', 'post', `/api/drafts/${draft.id}/publish`);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map(item => item.field)).toEqual(expect.arrayContaining(fields));

    expect({ posts: await countPosts(), recipes: await countRecipes() }).toEqual(before);
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft.id])).toBe('DRAFT');
    expect((await as('owner', 'get', `/api/drafts/${draft.id}`).expect(200)).body.data.data).toEqual(draft.data);
  });

  it('thiếu nguyên liệu PRIMARY: 400, nháp giữ nguyên', async () => {
    const draft = await createDraft({ ...completeRecipe, ingredients: [{ ingredient_id: 1 }] });
    const response = await as('owner', 'post', `/api/drafts/${draft.id}/publish`);
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft.id])).toBe('DRAFT');
  });

  it.each([
    ['món không tồn tại', { dish_id: 999 }, 'dish_id'],
    ['nguyên liệu không tồn tại', { ingredients: [{ ingredient_id: 999, role: 'PRIMARY' }] }, 'ingredients'],
    ['nguyên liệu trùng', { ingredients: [{ ingredient_id: 1, role: 'PRIMARY' }, { name: 'gạo' }] }, 'ingredients']
  ])('%s: 400 từ RPC, không tạo công thức dở dang', async (_name, override, field) => {
    const draft = await createDraft({ ...completeRecipe, ...override });
    const before = { posts: await countPosts(), recipes: await countRecipes() };
    const response = await as('owner', 'post', `/api/drafts/${draft.id}/publish`);
    expect(response.status).toBe(400);
    expect(response.body.error.details.map(item => item.field)).toContain(field);
    expect({ posts: await countPosts(), recipes: await countRecipes() }).toEqual(before);
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft.id])).toBe('DRAFT');
  });

  // Gọi thẳng RPC (bỏ qua bước kiểm tra ở Node): RPC phải tự chặn dữ liệu thiếu hoặc sai.
  it.each([
    ['rỗng', {}],
    ['dish_id là chuỗi', { ...completeRecipe, dish_id: '1' }],
    ['title là số', { ...completeRecipe, title: 123 }],
    ['content rỗng', { ...completeRecipe, content: '   ' }],
    ['ingredients không phải mảng', { ...completeRecipe, ingredients: 'x' }],
    ['quantity âm', { ...completeRecipe, ingredients: [{ ingredient_id: 1, role: 'PRIMARY', quantity: -1 }] }],
    ['step không phải object', { ...completeRecipe, steps: ['Chiên'] }],
    ['dish_id null', { ...completeRecipe, dish_id: null }]
  ])('RPC tự từ chối nháp %s mà không ghi gì', async (_name, data) => {
    // Tạo bằng RPC để dữ liệu sai kiểu vẫn vào được nháp, như khi ai đó ghi thẳng qua PostgREST.
    const { rows } = await asUser(owner, 'SELECT public.create_recipe_draft($1::jsonb) AS draft', [JSON.stringify(data)]);
    const draft = rows[0].draft.id;
    const before = { posts: await countPosts(), recipes: await countRecipes() };
    await expect(asUser(owner, 'SELECT public.publish_recipe_draft($1)', [draft])).rejects.toThrow('ERR_VALIDATION');
    expect({ posts: await countPosts(), recipes: await countRecipes() }).toEqual(before);
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft])).toBe('DRAFT');
  });

  it('nháp bị sửa thành thiếu trường ngay trước khi đăng vẫn không lọt qua RPC', async () => {
    const draft = await createDraft(completeRecipe);
    await admin('UPDATE ban_nhap_cong_thuc SET du_lieu = \'{"title":"Chỉ có tiêu đề"}\' WHERE ma_bai = $1', [draft.id]);
    await expect(asUser(owner, 'SELECT public.publish_recipe_draft($1)', [draft.id])).rejects.toThrow('ERR_VALIDATION');
    expect(await value('(SELECT trang_thai FROM bai_dang WHERE ma_bai = $1)', [draft.id])).toBe('DRAFT');
  });
});

describe('xác thực và quyền', () => {
  it.each([
    ['post', '/api/drafts'], ['get', '/api/me/drafts'], ['get', '/api/drafts/1'],
    ['put', '/api/drafts/1'], ['delete', '/api/drafts/1'], ['post', '/api/drafts/1/publish']
  ])('%s %s yêu cầu token', async (method, path) => {
    expect((await as(null, method, path)).status).toBe(401);
    expect(await countPosts()).toBe(1);
  });

  it('tài khoản LOCKED nhận 403, chưa có hồ sơ nhận 409 và không tạo gì', async () => {
    for (const [user, status, code] of [['locked', 403, 'FORBIDDEN'], ['no-profile', 409, 'PROFILE_NOT_FOUND']]) {
      expect(await as(user, 'post', '/api/drafts').send({ data: {} }))
        .toMatchObject({ status, body: { error: { code } } });
      expect(await as(user, 'get', '/api/me/drafts')).toMatchObject({ status, body: { error: { code } } });
    }
    expect(await countPosts()).toBe(1);
  });

  it('RPC từ chối khách, và từ chối tài khoản bị khóa khi gọi thẳng', async () => {
    await expect(asUser(null, 'SELECT public.create_recipe_draft($1::jsonb)', ['{}'])).rejects.toMatchObject({ code: '42501' });
    await expect(asUser(locked, 'SELECT public.create_recipe_draft($1::jsonb)', ['{}'])).rejects.toThrow('ERR_FORBIDDEN');
    expect(await countPosts()).toBe(1);
  });

  it('khách không đọc được ban_nhap_cong_thuc qua hàm nội bộ nào của nháp', async () => {
    const draft = await createDraft(completeRecipe);
    for (const call of [`public.get_recipe_draft(${draft.id})`, 'public.list_recipe_drafts(1, 20)']) {
      await expect(asUser(null, `SELECT ${call}`)).rejects.toMatchObject({ code: '42501' });
    }
  });
});

describe('dữ liệu gửi lên không hợp lệ', () => {
  it.each([
    ['type REVIEW ở ngoài', { type: 'REVIEW', data: { title: 'x' } }],
    ['type REVIEW trong data', { data: { type: 'REVIEW' } }],
    ['thiếu data', { type: 'RECIPE' }],
    ['data là mảng', { data: [] }],
    ['data là chuỗi', { data: 'x' }],
    ['dish_id là chuỗi', { data: { dish_id: '1' } }],
    ['title là số', { data: { title: 5 } }],
    ['ingredients không phải mảng', { data: { ingredients: 'x' } }],
    ['role sai', { data: { ingredients: [{ name: 'a', role: 'MAIN' }] } }],
    ['steps có phần tử không phải object', { data: { steps: ['a'] } }],
    ['tiêu đề quá dài', { data: { title: 'a'.repeat(151) } }],
    ['quá 50 bước', { data: { steps: Array.from({ length: 51 }, () => ({ content: 'a' })) } }]
  ])('POST: %s trả 400 và không tạo nháp', async (_name, body) => {
    const response = await as('owner', 'post', '/api/drafts').send(body);
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(await countPosts()).toBe(1);
  });

  it('PUT cũng kiểm tra và giữ nguyên nháp khi lỗi', async () => {
    const draft = await createDraft({ title: 'Giữ' });
    expect((await as('owner', 'put', `/api/drafts/${draft.id}`).send({ type: 'REVIEW', data: {} })).status).toBe(400);
    expect((await as('owner', 'get', `/api/drafts/${draft.id}`)).body.data.data).toEqual({ title: 'Giữ' });
  });

  it('id không hợp lệ trả 400 trước khi gọi database', async () => {
    expect((await as('owner', 'get', '/api/drafts/abc')).status).toBe(400);
    expect((await as('owner', 'post', '/api/drafts/0/publish')).status).toBe(400);
  });

  it('body vượt 100 KB trả 413', async () => {
    const response = await as('owner', 'post', '/api/drafts').send({ data: { content: 'a'.repeat(101 * 1024) } });
    expect(response).toMatchObject({ status: 413, body: { error: { code: 'PAYLOAD_TOO_LARGE' } } });
    expect(await countPosts()).toBe(1);
  });
});
