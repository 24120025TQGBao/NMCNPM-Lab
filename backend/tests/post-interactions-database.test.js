import { readFile } from 'node:fs/promises';

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it
} from 'vitest';

import { PGlite } from '@electric-sql/pglite';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

let db;

async function identity(role, id = '') {
  await db.exec('reset role');

  await db.query(
    "select set_config('request.jwt.claim.sub', $1, false)",
    [id]
  );

  await db.exec('set role ' + role);
}

async function call(sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows[0].value;
}

const detail = id =>
  call(
    'select public.get_public_post($1) as value',
    [id]
  );

const feed = () =>
  call(
    'select public.get_public_posts(1, 20) as value'
  );

const comments = (id, page = 1, limit = 20) =>
  call(
    'select public.get_public_post_comments($1, $2, $3) as value',
    [id, page, limit]
  );

const create = (id, parent = null) =>
  call(
    'select public.create_post_comment($1, $2, $3) as value',
    [id, 'Reply', parent]
  );

const react = (id, value) =>
  call(
    'select public.set_post_reaction($1, $2::text) as value',
    [id, value]
  );

const share = id =>
  call(
    'select public.share_public_post($1) as value',
    [id]
  );

beforeAll(async () => {
  db = await PGlite.create();

  const fixture = await readFile(
    new URL('./fixtures/sprint1-schema.sql', import.meta.url),
    'utf8'
  );

  await db.exec(fixture);

  // This fixture exercises upgrading existing Sprint 2 interactions. Read/reply
  // must come from the active release migration, never the archived reply SQL.
  for (const file of ['202612070001_post_interactions.sql']) {
    const sql = await readFile(
      new URL(
        '../../supabase/legacy-migrations/' + file,
        import.meta.url
      ),
      'utf8'
    );

    await db.exec(sql);
  }

  await db.exec(`
    INSERT INTO nguoi_dung(ma_nd,ten_hien_thi,email) VALUES ('${A}','A','a@private.test');
    INSERT INTO mon_an VALUES (1,'Dish','ACTIVE');
    INSERT INTO cong_thuc(ma_mon,ma_nguoi_tao,ten_ct) VALUES (1,'${A}','Recipe');
    INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai)
      VALUES ('${A}','RECIPE',1,'Old','Text','PUBLIC');
    INSERT INTO cam_xuc(ma_nd,ma_bai) VALUES ('${A}',1);
  `);

  const upgrade = await readFile(
    new URL('../../supabase/migrations/202612100004_like_dislike.sql', import.meta.url),
    'utf8'
  );
  await db.exec(upgrade);
  const { rows: legacy } = await db.query('select loai_cam_xuc from cam_xuc where ma_nd=$1', [A]);
  expect(legacy).toEqual([{ loai_cam_xuc: 'LIKE' }]);
  await db.exec(await readFile(
    new URL('../../supabase/migrations/202612110001_post_comments_read_reply.sql', import.meta.url),
    'utf8'
  ));
  // The Sprint 1 fixture predates the catalog and Supabase service role.
  await db.exec(`
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE TABLE public.thuoc_tinh_mon (ma_tt bigint PRIMARY KEY, nhom_tt text, gia_tri text);
    INSERT INTO public.thuoc_tinh_mon VALUES (1, 'LOAI_MON', 'QA Category');
  `);
  await db.exec(await readFile(
    new URL('../../supabase/migrations/202612130001_categories_service_role_read.sql', import.meta.url),
    'utf8'
  ));
  await db.exec(`
    INSERT INTO nguoi_dung(ma_nd,ten_hien_thi,email) VALUES ('${B}','B','b@private.test');
    INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES ('${B}',1,'DISLIKE');
  `);
  const likeOnly = await readFile(
    new URL('../../supabase/migrations/20261220104123_post_reactions_like_only.sql', import.meta.url),
    'utf8'
  );
  try {
    await expect(db.exec(likeOnly)).rejects.toThrow('Expected public.cam_xuc to be empty');
  } finally {
    await db.exec('ROLLBACK');
  }
  const { rows: reactions } = await db.query('SELECT loai_cam_xuc FROM cam_xuc ORDER BY loai_cam_xuc');
  expect(reactions).toEqual([{ loai_cam_xuc: 'DISLIKE' }, { loai_cam_xuc: 'LIKE' }]);

  await db.exec('DELETE FROM public.cam_xuc');
  await db.exec(likeOnly);
  const { rows: columns } = await db.query("SELECT attname FROM pg_attribute WHERE attrelid = 'public.cam_xuc'::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attname");
  expect(columns).toEqual([{ attname: 'ma_bai' }, { attname: 'ma_nd' }, { attname: 'tao_luc' }]);

  // The hosted schema may already have the original Like-only columns.
  await db.exec(likeOnly);
}, 30000);

afterAll(async () => {
  await db?.close();
});

it('grants the service role only the two catalog columns without write access', async () => {
  await identity('service_role');
  const result = await db.query('SELECT nhom_tt, gia_tri FROM public.thuoc_tinh_mon');
  expect(result.rows).toEqual([{ nhom_tt: 'LOAI_MON', gia_tri: 'QA Category' }]);
  await expect(db.query('SELECT ma_tt FROM public.thuoc_tinh_mon')).rejects.toMatchObject({ code: '42501' });
  await expect(db.query('UPDATE public.thuoc_tinh_mon SET gia_tri = NULL')).rejects.toMatchObject({ code: '42501' });
});

beforeEach(async () => {
  await db.exec(`
    RESET ROLE;

    TRUNCATE
      nguoi_dung,
      mon_an,
      cong_thuc,
      bai_dang,
      binh_luan,
      cam_xuc,
      luot_chia_se
    RESTART IDENTITY CASCADE;

    INSERT INTO nguoi_dung (
      ma_nd,
      ten_hien_thi,
      email
    )
    VALUES
      ('${A}', 'A', 'a@private.test'),
      ('${B}', 'B', 'b@private.test');

    INSERT INTO mon_an
    VALUES (1, 'Dish', 'ACTIVE');

    INSERT INTO cong_thuc (
      ma_mon,
      ma_nguoi_tao,
      ten_ct
    )
    VALUES (1, '${A}', 'Recipe');

    INSERT INTO bai_dang (
      ma_tac_gia,
      loai_bai,
      ma_ct,
      tieu_de,
      noi_dung,
      trang_thai
    )
    VALUES
      ('${A}', 'RECIPE', 1, 'One', 'Text', 'PUBLIC'),
      ('${B}', 'RECIPE', 1, 'Two', 'Text', 'PUBLIC'),
      ('${A}', 'RECIPE', 1, 'Hidden', 'Text', 'HIDDEN');

    INSERT INTO binh_luan (
      ma_bai,
      ma_tac_gia,
      noi_dung,
      trang_thai,
      tao_luc
    )
    VALUES
      (1, '${A}', 'Root', 'PUBLIC', '2026-12-01T00:00:00Z'),
      (1, '${A}', 'Secret hidden', 'HIDDEN', '2026-12-01T00:00:00Z'),
      (2, '${B}', 'Other post', 'PUBLIC', '2026-12-01T00:00:00Z'),
      (1, '${B}', 'Deleted', 'DELETED', '2026-12-01T00:00:00Z');

    INSERT INTO binh_luan (
      ma_bai,
      ma_tac_gia,
      noi_dung,
      parent_id,
      tao_luc
    )
    VALUES
      (1, '${B}', 'Public child of hidden', 2, '2026-12-01T00:00:00Z'),
      (1, '${B}', 'Public child', 1, '2026-12-01T00:00:00Z');
  `);

  await identity('authenticated', A);
});

describe('Sprint 2 interactions upgraded with active Sprint 3 migrations', () => {
  it('passes the final deployment contract with active read/reply RPCs and numeric counts', async () => {
    await db.exec('RESET ROLE');
    await db.exec(await readFile(
      new URL('../../supabase/tests/sprint3_post_interactions_contract.sql', import.meta.url),
      'utf8'
    ));
  });

  it('rejects a legacy feed response missing counts even when the RPC returns successfully', async () => {
    await db.exec('RESET ROLE');
    const { rows } = await db.query(
      "select pg_get_functiondef('public.get_public_posts(integer,integer)'::regprocedure) as definition"
    );
    const definition = rows[0].definition;
    const contract = await readFile(
      new URL('../../supabase/tests/sprint3_post_interactions_contract.sql', import.meta.url),
      'utf8'
    );
    try {
      await db.exec(definition.replace("'like_count'", "'legacy_like_count'"));
      await expect(db.exec(contract)).rejects.toThrow('missing or invalid post count');
    } finally {
      await db.exec('ROLLBACK');
      await db.exec(definition);
    }
  });

  it('Public page ordering and hidden comment filtering', async () => {
    await identity('anon');

    const first = await comments(1, 1, 2);
    const second = await comments(1, 2, 2);

    expect(first.total).toBe(3);
    expect(second.total).toBe(3);

    expect(
      [...first.data, ...second.data]
        .map(c => [c.id, c.parent_id])
    ).toEqual([
      [1, null],
      [5, 2],
      [6, 1]
    ]);

    expect(JSON.stringify(first))
      .not.toMatch(/Secret hidden|private.test|Deleted/);

    expect(await comments(1, 3, 2)).toEqual({
      data: [],
      total: 3
    });

    expect(await comments(3)).toBeNull();
    expect(await comments(999)).toBeNull();

    await expect(
      db.query('select * from luot_chia_se')
    ).rejects.toMatchObject({
      code: '42501'
    });
  });

  it('Root and reply are persisted correctly', async () => {
    const root = await call(
      "select public.create_post_comment(1, 'Root with explicit parent', NULL::bigint) as value"
    );

    const reply = await create(1, root.id);

    expect(root.parent_id).toBeNull();
    expect(reply.parent_id).toBe(root.id);
    expect(reply.author.id).toBe(A);

    const result = await comments(1);

    const savedReply = result.data.find(
      c => c.id === reply.id
    );

    expect(savedReply.parent_id).toBe(root.id);
  });

  it.each([2, 3, 4, 999])(
    'Rejects invalid parent %s',
    async parent => {
      await expect(
        create(1, parent)
      ).rejects.toThrow('ERR_INVALID_PARENT');

      expect((await comments(1)).total).toBe(3);
    }
  );

  it('Rejects non-public posts and anonymous writes', async () => {
    await expect(
      create(3)
    ).rejects.toThrow('ERR_POST_NOT_FOUND');

    await identity('anon');

    await expect(
      create(1)
    ).rejects.toMatchObject({
      code: '42501'
    });

    await expect(
      react(1, 'like')
    ).rejects.toMatchObject({
      code: '42501'
    });

    await expect(
      share(1)
    ).rejects.toMatchObject({
      code: '42501'
    });
  });

  it('rejects Dislike and supports both reaction signatures', async () => {
    await expect(react(1, 'dislike')).rejects.toThrow('ERR_VALIDATION');
    await expect(react(1, 'love')).rejects.toThrow('ERR_VALIDATION');
    expect(await react(1, 'like')).toEqual({ my_reaction: 'like', like_count: 1 });
    expect(await detail(1)).toMatchObject({ my_reaction: 'like', like_count: 1 });
    expect(await detail(1)).not.toHaveProperty('dislike_count');
    expect((await feed()).data.find(p => p.id === 1)).not.toHaveProperty('dislike_count');
    expect(await call('select public.set_post_reaction(1, false) as value'))
      .toEqual({ my_reaction: null, like_count: 0 });
  });

  it('Actual counts and per-user reaction state', async () => {
    // Thành viên A Like hai lần.
    expect(
      (await react(1, 'like')).like_count
    ).toBe(1);

    expect(
      (await react(1, 'like')).like_count
    ).toBe(1);

    await share(1);
    await create(1, 1);

    expect(await detail(1)).toMatchObject({
      like_count: 1,
      comment_count: 4,
      share_count: 1,
      my_reaction: 'like'
    });

    // Thành viên B chưa Like.
    await identity('authenticated', B);

    expect(await detail(1)).toMatchObject({
      like_count: 1,
      comment_count: 4,
      share_count: 1,
      my_reaction: null
    });

    await share(1);

    // Khách không có trạng thái Like cá nhân.
    await identity('anon');

    expect(await detail(1)).toMatchObject({
      like_count: 1,
      comment_count: 4,
      share_count: 2,
      my_reaction: null
    });

    const list = await feed();

    expect(
      list.data.find(p => p.id === 1)
    ).toMatchObject({
      like_count: 1,
      comment_count: 4,
      share_count: 2
    });

    expect(
      list.data.find(p => p.id === 2)
    ).toMatchObject({
      like_count: 0,
      comment_count: 1,
      share_count: 0
    });

    expect(
      list.data.some(p => p.id === 3)
    ).toBe(false);

    // Thành viên A bỏ Like hai lần.
    await identity('authenticated', A);

    await react(1, null);
    await react(1, null);

    expect(await detail(1)).toMatchObject({
      like_count: 0,
      my_reaction: null
    });
  });
});
