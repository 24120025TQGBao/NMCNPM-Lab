import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const supabaseRoot = new URL('../../supabase/', import.meta.url);
const readSql = rel => readFile(new URL(rel, supabaseRoot), 'utf8');

const AUTHOR_A = '11111111-1111-4111-8111-111111111111';
const MEMBER_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_Q = '33333333-3333-4333-8333-333333333333';

async function bootstrapDatabase({ withStorage = false } = {}) {
  const db = await PGlite.create({ extensions: { unaccent, pg_trgm } });
  const fixture = await readSql('tests/fixture.sql');
  await db.exec(fixture.split('CREATE TABLE public.bai_dang')[0]);
  await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated;');

  if (withStorage) {
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS storage;
      CREATE TABLE storage.buckets (
        id text PRIMARY KEY,
        name text NOT NULL,
        public boolean DEFAULT false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      CREATE TABLE storage.objects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id text NOT NULL REFERENCES storage.buckets(id),
        name text NOT NULL,
        owner uuid,
        UNIQUE (bucket_id, name)
      );
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
      GRANT SELECT ON storage.buckets TO anon, authenticated, service_role;
    `);
  }

  const versions = (await readdir(new URL('migrations/', supabaseRoot)))
    .filter(file => /^\d+_.+\.sql$/.test(file))
    .sort();

  for (const file of versions) {
    await db.exec(await readSql(`migrations/${file}`));
  }

  return { db, versions };
}

async function setIdentity(db, userId, role = 'authenticated') {
  await db.exec('RESET ROLE');
  await db.query(
    "SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', $2, false)",
    [userId ?? '', role]
  );
  if (role !== 'postgres') {
    await db.exec(`SET ROLE ${role}`);
  }
}

describe('Sprint 4 full 25-migration chain & verifier', () => {
  let db;
  let versions;

  beforeAll(async () => {
    ({ db, versions } = await bootstrapDatabase({ withStorage: true }));
    await db.exec(`
      INSERT INTO auth.users (id) VALUES
        ('${AUTHOR_A}'),
        ('${MEMBER_B}'),
        ('${ADMIN_Q}')
      ON CONFLICT (id) DO NOTHING;
      INSERT INTO public.nguoi_dung (ma_nd, ten_hien_thi, vai_tro, trang_thai) VALUES
        ('${AUTHOR_A}', 'Author A', 'USER', 'ACTIVE'),
        ('${MEMBER_B}', 'Member B', 'USER', 'ACTIVE'),
        ('${ADMIN_Q}', 'Admin Q', 'ADMIN', 'ACTIVE');
    `);
  }, 60000);

  afterAll(async () => {
    await db?.close();
  });

  it('replays all 25 numbered migrations cleanly and passes hosted verify.sql', async () => {
    expect(versions).toHaveLength(25);
    await setIdentity(db, '', 'postgres');
    await expect(db.exec(await readSql('hosted/verify.sql'))).resolves.toBeDefined();

    // Verify buckets & storage policies were created when storage schema exists.
    const { rows: buckets } = await db.query('SELECT id, public FROM storage.buckets ORDER BY id');
    expect(buckets).toEqual([
      { id: 'avatars', public: true },
      { id: 'post-media', public: false }
    ]);

    // Verify service_role has full SELECT on thuoc_tinh_mon (202612260003).
    const { rows: privs } = await db.query(`
      SELECT has_table_privilege('service_role', 'public.thuoc_tinh_mon', 'SELECT') AS ok
    `);
    expect(privs[0].ok).toBe(true);
  });

  it('also replays all 25 migrations and passes verify.sql without storage schema', async () => {
    const minimal = await bootstrapDatabase({ withStorage: false });
    try {
      expect(minimal.versions).toHaveLength(25);
      await expect(minimal.db.exec(await readSql('hosted/verify.sql'))).resolves.toBeDefined();
    } finally {
      await minimal.db.close();
    }
  }, 60000);

  it('enforces S46: excludes non-public recipes from match_dishes_v2 while keeping public/dataset recipes', async () => {
    await setIdentity(db, '', 'postgres');
    const { rows: [{ dish_id: dishId }] } = await db.query(`
      INSERT INTO public.mon_an (ten_mon, trang_thai) VALUES ('S46 Test Dish', 'ACTIVE') RETURNING ma_mon AS dish_id
    `);
    const { rows: [{ ing_id: ingId }] } = await db.query(`
      INSERT INTO public.nguyen_lieu (ten_nl) VALUES ('S46 Đậu đặc biệt') RETURNING ma_nl AS ing_id
    `);
    await db.query(`
      INSERT INTO public.nhom_di_ung (ma_nhom, slug, ten_nhom)
      VALUES (9901, 's46-gao', 'Gạo thử'), (9902, 's46-dau', 'Đậu thử')
      ON CONFLICT DO NOTHING
    `);
    await db.query(`
      UPDATE public.nguyen_lieu_nhom_di_ung
      SET ma_nhom = 9902, chua_ro = false
      WHERE ma_nl = $1
    `, [ingId]);

    // Community recipe linked to a post.
    const { rows: [{ recipe_id: postRecipeId }] } = await db.query(`
      INSERT INTO public.cong_thuc (ma_mon, ma_nguoi_tao, ten_ct, thoi_gian_phut, trang_thai, trang_thai_thanh_phan)
      VALUES ($1, '${AUTHOR_A}', 'Công thức cộng đồng S46', 15, 'ACTIVE', 'COMPLETE')
      RETURNING ma_ct AS recipe_id
    `, [dishId]);
    await db.query(`
      INSERT INTO public.ct_nguyen_lieu (ma_ct, ma_nl, so_luong, don_vi, vai_tro_nl)
      VALUES ($1, $2, 100, 'g', 'PRIMARY')
    `, [postRecipeId, ingId]);
    await db.query(`
      INSERT INTO public.buoc_cong_thuc (ma_ct, stt, noi_dung) VALUES ($1, 1, 'Luộc đậu')
    `, [postRecipeId]);
    const { rows: [{ post_id: postId }] } = await db.query(`
      INSERT INTO public.bai_dang (ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
      VALUES ('${AUTHOR_A}', 'RECIPE', $1, 'Bài S46', 'Nội dung S46', 'PUBLIC')
      RETURNING ma_bai AS post_id
    `, [postRecipeId]);

    // PUBLIC: recipe appears in both matching and allergy-filtered suggestions.
    await setIdentity(db, '', 'anon');
    const pubMatch = await db.query(
      'SELECT ma_ct FROM public.match_dishes_v2($1::bigint[], false, 100, 0, \'{}\') WHERE ma_mon = $2',
      [[ingId], dishId]
    );
    expect(pubMatch.rows[0]?.ma_ct).toBe(postRecipeId);

    // HIDDEN & DELETED: recipe disappears from both matching and allergy-filtered suggestions.
    for (const status of ['HIDDEN', 'DELETED']) {
      await setIdentity(db, '', 'postgres');
      await db.query('UPDATE public.bai_dang SET trang_thai = $1 WHERE ma_bai = $2', [status, postId]);

      await setIdentity(db, '', 'anon');
      const matched = await db.query(
        'SELECT ma_ct FROM public.match_dishes_v2($1::bigint[], false, 100, 0, \'{}\') WHERE ma_mon = $2',
        [[ingId], dishId]
      );
      const suggested = await db.query(
        'SELECT ma_ct FROM public.match_dishes_v2(\'{}\'::bigint[], false, 100, 0, \'{9901}\'::bigint[]) WHERE ma_mon = $1',
        [dishId]
      );
      expect(matched.rows[0]?.ma_ct ?? null).toBeNull();
      expect(suggested.rows[0]?.ma_ct ?? null).toBeNull();
    }

    // Adding a public dataset recipe on the same dish still returns that dataset recipe.
    await setIdentity(db, '', 'postgres');
    const { rows: [{ recipe_id: datasetRecipeId }] } = await db.query(`
      INSERT INTO public.cong_thuc (ma_mon, ma_nguoi_tao, ten_ct, thoi_gian_phut, trang_thai, trang_thai_thanh_phan)
      VALUES ($1, NULL, 'Công thức chuẩn S46', 20, 'ACTIVE', 'COMPLETE')
      RETURNING ma_ct AS recipe_id
    `, [dishId]);
    await db.query(`
      INSERT INTO public.ct_nguyen_lieu (ma_ct, ma_nl, so_luong, don_vi, vai_tro_nl)
      VALUES ($1, $2, 100, 'g', 'PRIMARY')
    `, [datasetRecipeId, ingId]);
    await db.query(`
      INSERT INTO public.buoc_cong_thuc (ma_ct, stt, noi_dung) VALUES ($1, 1, 'Hấp đậu')
    `, [datasetRecipeId]);

    await setIdentity(db, '', 'anon');
    const withDataset = await db.query(
      'SELECT ma_ct FROM public.match_dishes_v2($1::bigint[], false, 100, 0, \'{}\') WHERE ma_mon = $2',
      [[ingId], dishId]
    );
    expect(withDataset.rows[0]?.ma_ct).toBe(datasetRecipeId);
  });

  it('enforces S50: blocks interactions, reports, and public reads on REVIEW of HIDDEN/DELETED restaurant', async () => {
    await setIdentity(db, '', 'postgres');
    const { rows: [{ restaurant_id: restId }] } = await db.query(`
      INSERT INTO public.quan_an (ten_quan, dia_chi, vi_do, kinh_do, trang_thai, ma_chu_so_huu)
      VALUES ('Quán S50', '123 Đường S50', 10.77, 106.7, 'ACTIVE', '${AUTHOR_A}')
      RETURNING ma_quan AS restaurant_id
    `);

    await setIdentity(db, AUTHOR_A, 'authenticated');
    const { rows: [{ review }] } = await db.query(`
      SELECT public.create_review_post($1, 5, 'Đánh giá S50', 'Rất ngon và sạch sẽ', NULL, 55000) AS review
    `, [restId]);
    const reviewId = review.id;

    // Attach media and add an author comment to the review.
    await db.query(`
      SELECT public.attach_post_media($1, $2::jsonb)
    `, [reviewId, JSON.stringify([{ path: `${AUTHOR_A}/s50-photo.jpg`, type: 'IMAGE' }])]);
    const { rows: [{ comment: authorComment }] } = await db.query(
      'SELECT public.create_post_comment($1, $2) AS comment',
      [reviewId, 'Bình luận của tác giả S50']
    );

    // While ACTIVE: Member B can like, comment, reply, share, see post/comment for reporting, and read attachment.
    await setIdentity(db, MEMBER_B, 'authenticated');
    await expect(db.query('SELECT public.set_post_reaction($1, true)', [reviewId])).resolves.toBeDefined();
    const { rows: [{ comment: rootComment }] } = await db.query(
      'SELECT public.create_post_comment($1, $2) AS comment',
      [reviewId, 'Bình luận gốc S50']
    );
    await expect(db.query(
      'SELECT public.create_post_comment($1, $2, $3)',
      [reviewId, 'Trả lời S50', rootComment.id]
    )).resolves.toBeDefined();
    await expect(db.query('SELECT public.share_public_post($1)', [reviewId])).resolves.toBeDefined();

    const visibleBefore = await db.query('SELECT ma_bai FROM public.bai_dang WHERE ma_bai = $1', [reviewId]);
    expect(visibleBefore.rows).toHaveLength(1);
    const commentVisibleBefore = await db.query('SELECT ma_bl FROM public.binh_luan WHERE ma_bl = $1', [authorComment.id]);
    expect(commentVisibleBefore.rows).toHaveLength(1);
    const attBefore = await db.query('SELECT app_private.read_attachment($1, NULL) AS ok', [reviewId]);
    expect(attBefore.rows[0].ok).toBe(true);

    // When restaurant becomes HIDDEN or DELETED: all interactions & report-target lookups fail.
    for (const status of ['HIDDEN', 'DELETED']) {
      await setIdentity(db, '', 'postgres');
      await db.query('UPDATE public.quan_an SET trang_thai = $1 WHERE ma_quan = $2', [status, restId]);

      await setIdentity(db, MEMBER_B, 'authenticated');
      await expect(db.query('SELECT public.set_post_reaction($1, false)', [reviewId]))
        .rejects.toThrow('ERR_POST_NOT_FOUND');
      await expect(db.query('SELECT public.create_post_comment($1, $2)', [reviewId, 'Chặn']))
        .rejects.toThrow('ERR_POST_NOT_FOUND');
      await expect(db.query('SELECT public.create_post_comment($1, $2, $3)', [reviewId, 'Chặn', rootComment.id]))
        .rejects.toThrow('ERR_POST_NOT_FOUND');
      await expect(db.query('SELECT public.share_public_post($1)', [reviewId]))
        .rejects.toThrow('ERR_POST_NOT_FOUND');
      await expect(db.query('SELECT public.update_post_comment($1, $2, $3)', [reviewId, rootComment.id, 'Sửa chặn']))
        .rejects.toThrow('ERR_POST_NOT_FOUND');
      await expect(db.query('SELECT public.delete_post_comment($1, $2)', [reviewId, rootComment.id]))
        .rejects.toThrow('ERR_POST_NOT_FOUND');

      // Direct RLS lookups used by POST /api/reports return 0 rows for non-owner member B.
      const reportPostLookup = await db.query('SELECT ma_bai FROM public.bai_dang WHERE ma_bai = $1', [reviewId]);
      expect(reportPostLookup.rows).toHaveLength(0);
      const reportCommentLookup = await db.query('SELECT ma_bl FROM public.binh_luan WHERE ma_bl = $1', [authorComment.id]);
      expect(reportCommentLookup.rows).toHaveLength(0);

      // Attachments are hidden from member B.
      const attBlocked = await db.query('SELECT app_private.read_attachment($1, NULL) AS ok', [reviewId]);
      expect(attBlocked.rows[0].ok).toBe(false);

      // Author A and Admin Q can still read their own / moderated row.
      await setIdentity(db, AUTHOR_A, 'authenticated');
      const authorLookup = await db.query('SELECT ma_bai FROM public.bai_dang WHERE ma_bai = $1', [reviewId]);
      expect(authorLookup.rows).toHaveLength(1);

      await setIdentity(db, ADMIN_Q, 'authenticated');
      const adminLookup = await db.query('SELECT ma_bai FROM public.bai_dang WHERE ma_bai = $1', [reviewId]);
      expect(adminLookup.rows).toHaveLength(1);
    }
  });

  it('supports BE24 drafts + publish, BE25 post search, and FS03 attachments together', async () => {
    await setIdentity(db, '', 'postgres');
    const { rows: [{ dish_id: dishId }] } = await db.query(`
      INSERT INTO public.mon_an (ten_mon, trang_thai) VALUES ('Bún bò Sprint 4', 'ACTIVE') RETURNING ma_mon AS dish_id
    `);
    const { rows: [{ ing_id: ingId }] } = await db.query(`
      INSERT INTO public.nguyen_lieu (ten_nl) VALUES ('Thịt bò bắp S4') RETURNING ma_nl AS ing_id
    `);

    await setIdentity(db, AUTHOR_A, 'authenticated');
    // 1. Draft create -> update -> publish (BE24 calls 5-arg create_post_with_recipe -> FS03 6-arg default).
    const { rows: [{ draft }] } = await db.query(
      'SELECT public.create_recipe_draft($1::jsonb) AS draft',
      [JSON.stringify({ title: 'Nháp bún bò' })]
    );
    expect(draft.id).toBeGreaterThan(0);

    await db.query(
      'SELECT public.update_recipe_draft($1, $2::jsonb)',
      [draft.id, JSON.stringify({
        dish_id: dishId,
        title: 'Bún bò Huế chuẩn vị',
        content: 'Nấu nước dùng đậm đà',
        ingredients: [{ ingredient_id: ingId, quantity: 500, unit: 'g', role: 'PRIMARY' }],
        steps: [{ content: 'Ninh xương bò 2 tiếng' }]
      })]
    );

    const { rows: [{ published }] } = await db.query(
      'SELECT public.publish_recipe_draft($1) AS published',
      [draft.id]
    );
    expect(published.id).not.toBe(draft.id);
    expect(published.attachments).toEqual([]);

    // 2. Attach media to the published recipe post via FS03 RPC and read via get_public_post.
    const { rows: [{ attached }] } = await db.query(
      'SELECT public.attach_post_media($1, $2::jsonb) AS attached',
      [published.id, JSON.stringify([{ path: `${AUTHOR_A}/bun-bo.webp`, type: 'IMAGE' }])]
    );
    expect(attached).toHaveLength(1);
    expect(attached[0].path).toBe(`${AUTHOR_A}/bun-bo.webp`);

    await setIdentity(db, '', 'anon');
    const { rows: [{ detail }] } = await db.query('SELECT public.get_public_post($1) AS detail', [published.id]);
    expect(detail.attachments).toHaveLength(1);

    // 3. Search via BE25 search_public_posts (accent-insensitive).
    const { rows: [{ search }] } = await db.query(
      "SELECT public.search_public_posts('bun bo hue', 'RECIPE', 1, 10) AS search"
    );
    expect(search.total).toBeGreaterThanOrEqual(1);
    expect(search.data.some(item => item.id === published.id)).toBe(true);
  });
});
