import { readFile } from 'node:fs/promises';

import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll
} from 'vitest';

import { PGlite } from '@electric-sql/pglite';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const LOCKED = '44444444-4444-4444-8444-444444444444';
const MISSING = '55555555-5555-4555-8555-555555555555';

let db;

// Giả lập danh tính người dùng trong Supabase.
async function identity(role, id = '') {
  await db.exec('RESET ROLE');

  await db.query(
    "SELECT set_config('request.jwt.claim.sub', $1, false)",
    [id]
  );

  await db.exec(`SET ROLE ${role}`);
}

async function update(
  postId = 1,
  commentId = 1,
  content = 'Edited comment'
) {
  const result = await db.query(
    `SELECT public.update_post_comment(
      $1, $2, $3
    ) AS value`,
    [postId, commentId, content]
  );

  return result.rows[0].value;
}

async function remove(
  postId = 1,
  commentId = 1
) {
  const result = await db.query(
    `SELECT public.delete_post_comment(
      $1, $2
    ) AS value`,
    [postId, commentId]
  );

  return result.rows[0].value;
}

async function getComments(postId = 1) {
  const result = await db.query(
    `SELECT public.get_public_post_comments(
      $1, 1, 20
    ) AS value`,
    [postId]
  );

  return result.rows[0].value;
}

async function getStoredComment(commentId) {
  await db.exec('RESET ROLE');

  const result = await db.query(
    `SELECT *
     FROM public.binh_luan
     WHERE ma_bl = $1`,
    [commentId]
  );

  return result.rows[0];
}

beforeAll(async () => {
  db = await PGlite.create();

  const fixture = await readFile(
    new URL(
      './fixtures/sprint1-schema.sql',
      import.meta.url
    ),
    'utf8'
  );

  await db.exec(fixture);

  // Bổ sung schema cần thiết cho RPC BE25.
  await db.exec(`
    CREATE ROLE service_role NOLOGIN BYPASSRLS;

    CREATE TABLE public.quan_an (
      ma_quan bigint PRIMARY KEY,
      ten_quan text NOT NULL,
      trang_thai text NOT NULL DEFAULT 'ACTIVE'
    );

    ALTER TABLE public.bai_dang
      ADD COLUMN ma_quan bigint
        REFERENCES public.quan_an;
  `);

  // Cài đặt RPC đọc bình luận hiện có của repo.
  await db.exec(await readFile(
    new URL(
      '../../supabase/migrations/202612110001_post_comments_read_reply.sql',
      import.meta.url
    ),
    'utf8'
  ));

  // Cài đặt hai RPC sửa/xóa bình luận.
  await db.exec(await readFile(
    new URL(
      '../../supabase/comment_mutations.sql',
      import.meta.url
    ),
    'utf8'
  ));

}, 30000);

beforeEach(async () => {
  await db.exec(`
    RESET ROLE;

    TRUNCATE
      nguoi_dung,
      mon_an,
      cong_thuc,
      quan_an,
      bai_dang,
      binh_luan
    RESTART IDENTITY CASCADE;

    INSERT INTO nguoi_dung (
      ma_nd,
      ten_hien_thi,
      email,
      vai_tro,
      trang_thai
    )
    VALUES
      ('${A}', 'Author A', 'a@private.test', 'USER', 'ACTIVE'),
      ('${B}', 'Author B', 'b@private.test', 'USER', 'ACTIVE'),
      ('${ADMIN}', 'Admin', NULL, 'ADMIN', 'ACTIVE'),
      ('${LOCKED}', 'Locked user', NULL, 'USER', 'LOCKED');

    INSERT INTO mon_an
    VALUES (1, 'Pho bo', 'ACTIVE');

    INSERT INTO cong_thuc (
      ma_mon,
      ma_nguoi_tao,
      ten_ct
    )
    VALUES (1, '${A}', 'Recipe');

    INSERT INTO quan_an
    VALUES
      (1, 'Active restaurant', 'ACTIVE'),
      (2, 'Hidden restaurant', 'HIDDEN');

    -- Post 1 và 2: PUBLIC.
    -- Post 3: HIDDEN.
    INSERT INTO bai_dang (
      ma_tac_gia,
      loai_bai,
      ma_ct,
      tieu_de,
      noi_dung,
      trang_thai
    )
    VALUES
      ('${A}', 'RECIPE', 1, 'Post 1', 'Text', 'PUBLIC'),
      ('${B}', 'RECIPE', 1, 'Post 2', 'Text', 'PUBLIC'),
      ('${A}', 'RECIPE', 1, 'Post 3', 'Text', 'HIDDEN');

    -- Post 4: Review của quán HIDDEN.
    -- Post 5: Review của quán ACTIVE.
    INSERT INTO bai_dang (
      ma_tac_gia,
      loai_bai,
      ma_quan,
      tieu_de,
      noi_dung,
      trang_thai
    )
    VALUES
      ('${A}', 'REVIEW', 2, 'Review 1', 'Text', 'PUBLIC'),
      ('${A}', 'REVIEW', 1, 'Review 2', 'Text', 'PUBLIC');

    -- Comment 1: bình luận gốc của A.
    -- Comment 2: bình luận con của B.
    INSERT INTO binh_luan (
      ma_bai,
      ma_tac_gia,
      noi_dung,
      trang_thai,
      parent_id,
      tao_luc
    )
    VALUES
      (
        1, '${A}', 'Original comment',
        'PUBLIC', NULL, '2026-12-01T00:00:00Z'
      ),
      (
        1, '${B}', 'Reply',
        'PUBLIC', 1, '2026-12-02T00:00:00Z'
      ),
      (
        1, '${A}', 'Hidden comment',
        'HIDDEN', NULL, '2026-12-03T00:00:00Z'
      ),
      (
        1, '${A}', 'Deleted comment',
        'DELETED', NULL, '2026-12-03T00:00:00Z'
      ),
      (
        2, '${A}', 'Comment on another post',
        'PUBLIC', NULL, '2026-12-03T00:00:00Z'
      ),
      (
        3, '${A}', 'Comment on hidden post',
        'PUBLIC', NULL, '2026-12-03T00:00:00Z'
      ),
      (
        4, '${A}', 'Comment on hidden restaurant review',
        'PUBLIC', NULL, '2026-12-03T00:00:00Z'
      ),
      (
        5, '${A}', 'Comment on active restaurant review',
        'PUBLIC', NULL, '2026-12-03T00:00:00Z'
      );
  `);

  // Mặc định đăng nhập bằng tài khoản A.
  await identity('authenticated', A);
});

afterAll(async () => {
  await db?.close();
});

describe('BE25 - Update comment RPC', () => {

  it('allows the author to edit their comment', async () => {
    const result = await update();

    expect(result).toMatchObject({
      id: 1,
      post_id: 1,
      content: 'Edited comment',
      parent_id: null,
      author: {
        id: A,
        display_name: 'Author A'
      }
    });

    expect(result.edited_at).not.toBeNull();

    const stored = await getStoredComment(1);

    expect(stored.noi_dung).toBe('Edited comment');
    expect(stored.sua_luc).not.toBeNull();
    expect(stored.trang_thai).toBe('PUBLIC');
  });

  it('preserves created_at and author', async () => {
    const original = await getComments();

    const before = original.data.find(
      comment => comment.id === 1
    );

    const after = await update();

    expect(after.created_at).toBe(before.created_at);
    expect(after.author).toEqual(before.author);
    expect(after.parent_id).toBe(before.parent_id);
    expect(after.edited_at).not.toBeNull();
  });

  it('preserves parent_id when editing a reply', async () => {
    await identity('authenticated', B);

    const result = await update(
      1,
      2,
      'Edited reply'
    );

    expect(result).toMatchObject({
      id: 2,
      post_id: 1,
      parent_id: 1,
      content: 'Edited reply'
    });
  });

  it('trims the updated content', async () => {
    const result = await update(
      1,
      1,
      '   Edited comment   '
    );

    expect(result.content).toBe('Edited comment');
  });

  it.each([
    '',
    '   ',
    '\t\n',
    null,
    'a'.repeat(2001)
  ])('rejects invalid content', async content => {
    await expect(
      update(1, 1, content)
    ).rejects.toThrow('ERR_VALIDATION');

    const stored = await getStoredComment(1);

    expect(stored.noi_dung)
      .toBe('Original comment');

    expect(stored.sua_luc).toBeNull();
  });

  it('does not expose the author email', async () => {
    const result = await update();

    expect(result.author).not.toHaveProperty('email');

    expect(JSON.stringify(result))
      .not.toContain('a@private.test');
  });

  it('returns updated content in the public reader', async () => {
    await update();

    await identity('anon');

    const result = await getComments();

    const comment = result.data.find(
      item => item.id === 1
    );

    expect(comment.content).toBe('Edited comment');
    expect(comment.edited_at).not.toBeNull();
  });

  it('allows editing a comment on an active restaurant review', async () => {
    const result = await update(
      5,
      8,
      'Edited review comment'
    );

    expect(result.content).toBe('Edited review comment');
  });
});

describe('BE25 - Delete comment RPC', () => {

  it('allows the author to soft-delete their comment', async () => {
    const result = await remove();

    expect(result).toEqual({
      id: 1,
      post_id: 1,
      status: 'DELETED'
    });

    const stored = await getStoredComment(1);

    // Bản ghi vẫn còn trong DB.
    expect(stored).toBeDefined();
    expect(stored.trang_thai).toBe('DELETED');

    expect(stored.noi_dung)
      .toBe('Original comment');
  });

  it('excludes the deleted comment from public results', async () => {
    await remove();

    await identity('anon');

    const result = await getComments();

    expect(result.total).toBe(1);

    expect(
      result.data.map(comment => comment.id)
    ).not.toContain(1);
  });

  it('preserves public replies when deleting their parent', async () => {
    await remove();

    await identity('anon');

    const result = await getComments();

    expect(result.data).toHaveLength(1);

    expect(result.data[0]).toMatchObject({
      id: 2,
      parent_id: 1,
      content: 'Reply'
    });
  });

  it('rejects editing a deleted comment', async () => {
    await remove();

    await expect(
      update()
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });

  it('rejects deleting the same comment twice', async () => {
    await remove();

    await expect(
      remove()
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });
});


describe.each([
  ['update', update],
  ['delete', remove]
])('BE25 - %s authorization', (_name, mutate) => {

  it('rejects another user from modifying the comment', async () => {
    await identity('authenticated', B);

    await expect(
      mutate(1, 1)
    ).rejects.toThrow('ERR_FORBIDDEN');

    const stored = await getStoredComment(1);

    expect(stored.noi_dung).toBe('Original comment');
    expect(stored.trang_thai).toBe('PUBLIC');
    expect(stored.sua_luc).toBeNull();
  });

  it('rejects admin modifying another user comment through this RPC', async () => {
    await identity('authenticated', ADMIN);

    await expect(
      mutate(1, 1)
    ).rejects.toThrow('ERR_FORBIDDEN');
  });

  it('rejects a locked user', async () => {
    await identity('authenticated', LOCKED);

    await expect(
      mutate(1, 1)
    ).rejects.toThrow('ERR_FORBIDDEN');
  });

  it('rejects a user without a profile', async () => {
    await identity('authenticated', MISSING);

    await expect(
      mutate(1, 1)
    ).rejects.toThrow('ERR_PROFILE_NOT_FOUND');
  });

  it('rejects an anonymous caller', async () => {
    await identity('anon');

    await expect(
      mutate(1, 1)
    ).rejects.toMatchObject({
      code: '42501'
    });
  });

  it('rejects a nonexistent comment', async () => {
    await expect(
      mutate(1, 999)
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });

  it('rejects a comment that belongs to another post', async () => {
    await expect(
      mutate(1, 5)
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });

  it('rejects a hidden comment', async () => {
    await expect(
      mutate(1, 3)
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });

  it('rejects a deleted comment', async () => {
    await expect(
      mutate(1, 4)
    ).rejects.toThrow('ERR_COMMENT_NOT_FOUND');
  });

  it('rejects comments on a hidden post', async () => {
    await expect(
      mutate(3, 6)
    ).rejects.toThrow('ERR_POST_NOT_FOUND');
  });

  it('rejects a nonexistent post', async () => {
    await expect(
      mutate(999, 1)
    ).rejects.toThrow('ERR_POST_NOT_FOUND');
  });

  it('rejects comments on reviews of hidden restaurants', async () => {
    await expect(
      mutate(4, 7)
    ).rejects.toThrow('ERR_POST_NOT_FOUND');
  });
});