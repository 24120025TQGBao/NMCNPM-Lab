import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';

const root = new URL('../../supabase/', import.meta.url);

const sql = path =>
  readFileSync(new URL(path, root), 'utf8');

const db = await PGlite.create({
  extensions: { unaccent }
});

const owner = '11111111-1111-4111-8111-111111111111';

let passed = 0;
let failed = 0;

async function test(name, query, params, expected) {
  let actual;

  try {
    await db.query(query, params);
    actual = 'SUCCESS';
  } catch (error) {
    actual = error.message;
  }

  const ok = actual === expected;

  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}`, {
    expected,
    actual
  });

  if (ok) passed++;
  else failed++;
}

async function resetIdentity() {
  await db.exec('RESET ROLE');

  await db.exec(`
    SELECT set_config('request.jwt.claim.sub', '', false);
    SELECT set_config('request.jwt.claim.role', '', false);
  `);
}

async function authenticate() {
  await db.query(`
    SELECT set_config('request.jwt.claim.sub', $1, false)
  `, [owner]);

  await db.exec(`
    SELECT set_config(
      'request.jwt.claim.role',
      'authenticated',
      false
    );

    SET ROLE authenticated;
  `);
}

try {
  // 1. Khởi tạo database cục bộ.
  await db.exec(
    sql('tests/fixture.sql')
      .split('CREATE TABLE public.bai_dang')[0]
  );

  await db.exec(`
    GRANT USAGE ON SCHEMA auth
    TO anon, authenticated;
  `);

  // 2. Chạy toàn bộ migration.
  const versions = readdirSync(
    new URL('migrations/', root)
  )
    .filter(file => /^\d+_.*\.sql$/.test(file))
    .sort();

  for (const file of versions) {
    await db.exec(sql('migrations/' + file));
  }

  console.log('S50 migrations:', versions.length);
  console.log('Latest migration:', versions.at(-1));

  // 3. Tạo tài khoản, quán và bài REVIEW.
  await db.exec(`
    INSERT INTO auth.users(id)
    VALUES ('${owner}');

    INSERT INTO nguoi_dung(ma_nd, ten_hien_thi)
    VALUES ('${owner}', 'QA S50');

    INSERT INTO quan_an(
      ma_chu_so_huu,
      ten_quan,
      dia_chi,
      vi_do,
      kinh_do,
      trang_thai
    )
    VALUES (
      '${owner}',
      'QA Restaurant',
      'QA Address',
      10.77,
      106.69,
      'ACTIVE'
    );

    INSERT INTO bai_dang(
      ma_tac_gia,
      loai_bai,
      ma_quan,
      tieu_de,
      noi_dung,
      trang_thai
    )
    VALUES (
      '${owner}',
      'REVIEW',
      1,
      'QA Review',
      'Test S50',
      'PUBLIC'
    );
  `);

  // 4. Kiểm thử từng trạng thái quán.
  for (const status of ['ACTIVE', 'HIDDEN', 'DELETED']) {
    await resetIdentity();

    await db.query(`
      UPDATE public.quan_an
      SET trang_thai = $1
      WHERE ma_quan = 1
    `, [status]);

    await authenticate();

    const expected = status === 'ACTIVE'
      ? 'SUCCESS'
      : 'ERR_POST_NOT_FOUND';

    console.log(`\nRestaurant status: ${status}`);

    // Like.
    await test(
      `${status} - Like`,
      `SELECT public.set_post_reaction(
        1, true
      )`,
      [],
      expected
    );

    // Unlike.
    await test(
      `${status} - Unlike`,
      `SELECT public.set_post_reaction(
        1, false
      )`,
      [],
      expected
    );

    // Overload text.
    await test(
      `${status} - Reaction text`,
      `SELECT public.set_post_reaction(
        1, 'like'::text
      )`,
      [],
      expected
    );

    // Comment phiên bản cũ.
    await test(
      `${status} - Comment legacy`,
      `SELECT public.create_post_comment(
        1, 'QA comment'
      )`,
      [],
      expected
    );

    // Comment phiên bản hiện tại.
    await test(
      `${status} - Comment`,
      `SELECT public.create_post_comment(
        1, 'QA comment', NULL::bigint
      )`,
      [],
      expected
    );

    // Share.
    await test(
      `${status} - Share`,
      `SELECT public.share_public_post(1)`,
      [],
      expected
    );
  }

  await resetIdentity();

  console.log('\n===== S50 TEST SUMMARY =====');
  console.log('Passed:', passed);
  console.log('Failed:', failed);
  console.log('Total:', passed + failed);

  if (failed > 0) {
    process.exitCode = 1;
  }

} finally {
  await db.close();
}
