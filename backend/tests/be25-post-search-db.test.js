import { readFile } from 'node:fs/promises';

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll
} from 'vitest';

import { PGlite } from '@electric-sql/pglite';

const A = '11111111-1111-4111-8111-111111111111';

let db;

async function search(
  q,
  type = 'RECIPE',
  page = 1,
  limit = 20
) {
  const result = await db.query(
    `SELECT public.search_public_posts(
      $1, $2, $3, $4
    ) AS value`,
    [q, type, page, limit]
  );

  return result.rows[0].value;
}

beforeAll(async () => {
  db = await PGlite.create();

  // Sử dụng fixture có sẵn của repo.
  const fixture = await readFile(
    new URL('./fixtures/sprint1-schema.sql', import.meta.url),
    'utf8'
  );

  await db.exec(fixture);

  // Bổ sung schema còn thiếu trong fixture cũ.
  // Chỉ áp dụng cho database kiểm thử.
  await db.exec(`
    CREATE ROLE service_role NOLOGIN BYPASSRLS;

    CREATE TABLE public.quan_an (
      ma_quan bigint PRIMARY KEY,
      ten_quan text NOT NULL,
      trang_thai text NOT NULL DEFAULT 'ACTIVE'
    );

    ALTER TABLE public.bai_dang
      ADD COLUMN ma_quan bigint REFERENCES public.quan_an,
      ADD COLUMN ma_mon_da_dung bigint REFERENCES public.mon_an,
      ADD COLUMN sua_luc timestamptz,
      ADD COLUMN diem_danh_gia smallint,
      ADD COLUMN gia_da_tra numeric(12,2);
  `);

  // Lấy hàm chuẩn hóa thật từ migration baseline.
  const baseline = await readFile(
    new URL(
      '../../supabase/migrations/202612100001_hosted_baseline.sql',
      import.meta.url
    ),
    'utf8'
  );

  const normalizeFunction = baseline.match(
    /CREATE OR REPLACE FUNCTION public\.normalize_ingredient_name\(value text\)[\s\S]*?\$function\$;/
  );

  expect(normalizeFunction).not.toBeNull();

  await db.exec(normalizeFunction[0]);

  // Cài đặt RPC BE25.
  const migration = await readFile(
    new URL(
      '../../supabase/search_public_posts.sql',
      import.meta.url
    ),
    'utf8'
  );

  await db.exec(migration);

  // Chuẩn bị dữ liệu kiểm thử.
  await db.exec(`
    INSERT INTO nguoi_dung (
      ma_nd,
      ten_hien_thi,
      email
    )
    VALUES ('${A}', 'Minh', 'minh@private.test');

    INSERT INTO mon_an
      (ma_mon, ten_mon, trang_thai)
    VALUES
      (1, 'Phở bò', 'ACTIVE'),
      (2, 'Bánh mì', 'ACTIVE'),
      (3, 'Bún chả', 'ACTIVE');

    INSERT INTO cong_thuc
      (ma_mon, ma_nguoi_tao, ten_ct)
    VALUES
      (1, '${A}', 'Công thức phở'),
      (2, '${A}', 'Công thức bánh mì');

    INSERT INTO quan_an
      (ma_quan, ten_quan, trang_thai)
    VALUES
      (1, 'Phở Hòa Pasteur', 'ACTIVE'),
      (2, 'Phở Quán Ẩn', 'HIDDEN'),
      (3, 'Phở Quán Đã Xóa', 'DELETED');

    -- Bài RECIPE: ID từ 1 đến 6.
    INSERT INTO bai_dang (
      ma_tac_gia,
      loai_bai,
      ma_ct,
      tieu_de,
      noi_dung,
      trang_thai,
      tao_luc
    )
    VALUES
      (
        '${A}', 'RECIPE', 2,
        'Đậu hũ áp chảo', 'Nước sốt đậm đà',
        'PUBLIC', '2026-12-01T00:00:00Z'
      ),
      (
        '${A}', 'RECIPE', 1,
        'Bữa sáng', 'Cách nấu tại nhà',
        'PUBLIC', '2026-12-02T00:00:00Z'
      ),
      (
        '${A}', 'RECIPE', 1,
        'Bữa tối', 'Nấu tại nhà',
        'PUBLIC', '2026-12-02T00:00:00Z'
      ),
      (
        '${A}', 'RECIPE', 1,
        'Bài bị ẩn', 'Nội dung bí mật',
        'HIDDEN', '2026-12-03T00:00:00Z'
      ),
      (
        '${A}', 'RECIPE', 1,
        'Bản nháp', 'Chưa đăng',
        'DRAFT', '2026-12-03T00:00:00Z'
      ),
      (
        '${A}', 'RECIPE', 1,
        'Bài đã xóa', 'Nội dung đã xóa',
        'DELETED', '2026-12-03T00:00:00Z'
      );

    -- Bài REVIEW: ID từ 7 đến 11.
    INSERT INTO bai_dang (
      ma_tac_gia,
      loai_bai,
      ma_quan,
      ma_mon_da_dung,
      tieu_de,
      noi_dung,
      trang_thai,
      diem_danh_gia,
      gia_da_tra,
      tao_luc
    )
    VALUES
      (
        '${A}', 'REVIEW', 1, 3,
        'Bữa trưa', 'Phục vụ nhanh',
        'PUBLIC', 5, 65000,
        '2026-12-04T00:00:00Z'
      ),
      (
        '${A}', 'REVIEW', 1, NULL,
        'Quán quen', 'Phục vụ tốt',
        'PUBLIC', 4, NULL,
        '2026-12-05T00:00:00Z'
      ),
      (
        '${A}', 'REVIEW', 2, 1,
        'Quán bị ẩn', 'Không được hiển thị',
        'PUBLIC', 3, NULL,
        '2026-12-06T00:00:00Z'
      ),
      (
        '${A}', 'REVIEW', 1, 1,
        'Review bị ẩn', 'Không được hiển thị',
        'HIDDEN', 3, NULL,
        '2026-12-06T00:00:00Z'
      ),
      (
        '${A}', 'REVIEW', 3, 1,
        'Review quán đã xóa', 'Không được hiển thị',
        'PUBLIC', 3, NULL,
        '2026-12-06T00:00:00Z'
      );

    -- Like-only: không sử dụng loai_cam_xuc.
    INSERT INTO cam_xuc (ma_nd, ma_bai)
    VALUES ('${A}', 2);

    INSERT INTO binh_luan (
      ma_bai,
      ma_tac_gia,
      noi_dung,
      trang_thai
    )
    VALUES
      (2, '${A}', 'Bình luận công khai', 'PUBLIC'),
      (2, '${A}', 'Bình luận bị ẩn', 'HIDDEN'),
      (2, '${A}', 'Bình luận đã xóa', 'DELETED');

    INSERT INTO luot_chia_se (
      ma_bai,
      ma_nd
    )
    VALUES (2, '${A}');
  `);

  // Thực hiện truy vấn dưới quyền khách.
  await db.exec('SET ROLE anon');

}, 30000);

afterAll(async () => {
  await db?.close();
});

describe('search_public_posts RPC (BE25)', () => {

  it('searches by post title', async () => {
    const result = await search('dau hu');

    expect(result.total).toBe(1);
    expect(result.data[0].id).toBe(1);
    expect(result.data[0].title)
      .toBe('Đậu hũ áp chảo');
  });

  it('searches by post content', async () => {
    const result = await search('dam da');

    expect(result.total).toBe(1);
    expect(result.data[0].id).toBe(1);
  });

  it('searches RECIPE by dish name', async () => {
    const result = await search('pho bo');

    expect(result.total).toBe(2);

    expect(result.data.map(post => post.id))
      .toEqual([3, 2]);
  });

  it('searches REVIEW by dish name', async () => {
    const result = await search(
      'bun cha',
      'REVIEW'
    );

    expect(result.total).toBe(1);
    expect(result.data[0].id).toBe(7);

    expect(result.data[0].dish).toEqual({
      id: 3,
      name: 'Bún chả'
    });
  });

  it('searches REVIEW by restaurant name', async () => {
    const result = await search(
      'pho hoa',
      'REVIEW'
    );

    expect(result.total).toBe(2);

    expect(result.data.map(post => post.id))
      .toEqual([8, 7]);
  });

  it('is case-insensitive and accent-insensitive', async () => {
    const queries = [
      'pho bo',
      'PHO BO',
      'Phở bò',
      'PHỞ BÒ',
      '  phở   bò  '
    ];

    for (const query of queries) {
      const result = await search(query);

      expect(result.total).toBe(2);

      expect(result.data.map(post => post.id))
        .toEqual([3, 2]);
    }
  });

  it('excludes HIDDEN, DRAFT and DELETED posts', async () => {
    const result = await search('pho');

    expect(result.total).toBe(2);

    const ids = result.data.map(post => post.id);

    expect(ids).toEqual([3, 2]);

    expect(ids).not.toContain(4);
    expect(ids).not.toContain(5);
    expect(ids).not.toContain(6);
  });

  it('excludes reviews of non-ACTIVE restaurants', async () => {
    const result = await search('pho', 'REVIEW');

    const ids = result.data.map(post => post.id);

    expect(result.total).toBe(2);
    expect(ids).toEqual([8, 7]);

    expect(ids).not.toContain(9);
    expect(ids).not.toContain(11);
  });

  it('excludes hidden reviews', async () => {
    const result = await search(
      'pho hoa',
      'REVIEW'
    );

    expect(result.data.map(post => post.id))
      .not.toContain(10);
  });

  it('filters only RECIPE posts', async () => {
    const result = await search('pho', 'RECIPE');

    expect(result.total).toBe(2);

    expect(
      result.data.every(post => post.type === 'RECIPE')
    ).toBe(true);
  });

  it('filters only REVIEW posts', async () => {
    const result = await search('pho', 'REVIEW');

    expect(result.total).toBe(2);

    expect(
      result.data.every(post => post.type === 'REVIEW')
    ).toBe(true);
  });

  it('paginates without changing the total count', async () => {
    const page1 = await search(
      'pho', 'RECIPE', 1, 1
    );

    const page2 = await search(
      'pho', 'RECIPE', 2, 1
    );

    expect(page1.total).toBe(2);
    expect(page2.total).toBe(2);

    expect(page1.data).toHaveLength(1);
    expect(page2.data).toHaveLength(1);

    expect(page1.data[0].id).toBe(3);
    expect(page2.data[0].id).toBe(2);
  });

  it('returns an empty page when the offset exceeds total', async () => {
    const result = await search(
      'pho', 'RECIPE', 3, 1
    );

    expect(result.total).toBe(2);
    expect(result.data).toEqual([]);
  });

  it('returns an empty array when no posts match', async () => {
    const result = await search('xyzxyzxyz');

    expect(result).toEqual({
      total: 0,
      data: []
    });
  });

  it('returns correct interaction counts', async () => {
    const result = await search('pho');

    const post = result.data.find(
      item => item.id === 2
    );

    expect(post).toMatchObject({
      like_count: 1,
      comment_count: 1,
      share_count: 1
    });

    expect(post).not.toHaveProperty('dislike_count');
  });

  it('returns zero when a post has no interactions', async () => {
    const result = await search('pho');

    const post = result.data.find(
      item => item.id === 3
    );

    expect(post).toMatchObject({
      like_count: 0,
      comment_count: 0,
      share_count: 0
    });
  });

  it('returns REVIEW rating and price', async () => {
    const result = await search(
      'bun cha',
      'REVIEW'
    );

    expect(result.data[0]).toMatchObject({
      id: 7,
      rating: 5,
      price_paid: 65000,
      restaurant: {
        id: 1,
        name: 'Phở Hòa Pasteur'
      }
    });
  });

  it('supports a REVIEW without a linked dish', async () => {
    const result = await search(
      'quan quen',
      'REVIEW'
    );

    expect(result.total).toBe(1);

    expect(result.data[0]).toMatchObject({
      id: 8,
      dish: null
    });
  });

  it('does not expose author email', async () => {
    const result = await search('pho');

    for (const post of result.data) {
      expect(post.author).toEqual({
        id: A,
        display_name: 'Minh'
      });
    }

    expect(JSON.stringify(result))
      .not.toContain('minh@private.test');
  });

  it('treats SQL wildcard characters as literal text', async () => {
    for (const q of ['%%', '__']) {
      const result = await search(q);

      expect(result).toEqual({
        total: 0,
        data: []
      });
    }
  });

  it.each([
    ['', 'RECIPE', 1, 20],
    ['a', 'RECIPE', 1, 20],
    [null, 'RECIPE', 1, 20],
    ['pho', 'ALL', 1, 20],
    ['pho', 'RECIPE', 0, 20],
    ['pho', 'RECIPE', 1, 0],
    ['pho', 'RECIPE', 1, 51]
  ])(
    'rejects invalid parameters: %s, %s, %s, %s',
    async (q, type, page, limit) => {
      await expect(
        search(q, type, page, limit)
      ).rejects.toThrow('ERR_VALIDATION');
    }
  );
});