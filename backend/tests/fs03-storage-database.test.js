import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const LOCKED = '33333333-3333-4333-8333-333333333333';
const ADMIN = '44444444-4444-4444-8444-444444444444';

let db;

const readSql = rel => readFile(new URL(rel, import.meta.url), 'utf8');

async function useIdentity(id, role = 'authenticated') {
  await db.exec('reset role');
  await db.query(
    "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)",
    [id, role]
  );
  await db.exec(`set local role ${role}`);
}

const STORAGE_FIXTURE = `
  CREATE TABLE IF NOT EXISTS public.luot_chia_se (
    ma_chia_se bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ma_bai bigint NOT NULL REFERENCES public.bai_dang(ma_bai) ON DELETE CASCADE,
    ma_nd uuid NOT NULL REFERENCES public.nguoi_dung(ma_nd) ON DELETE CASCADE,
    tao_luc timestamptz NOT NULL DEFAULT now()
  );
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

  CREATE OR REPLACE FUNCTION storage.foldername(name text)
  RETURNS text[]
  LANGUAGE plpgsql
  IMMUTABLE
  AS $$
  DECLARE
    _parts text[];
  BEGIN
    SELECT string_to_array(name, '/') INTO _parts;
    RETURN _parts[1:array_length(_parts, 1) - 1];
  END;
  $$;
`;

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(await readSql('../../supabase/tests/fixture.sql'));
  await db.exec(await readSql('../../supabase/legacy-migrations/202611110001_integrity.sql'));
  await db.exec(await readSql('../../supabase/legacy-migrations/202611110002_access.sql'));
  await db.exec(STORAGE_FIXTURE);
  await db.exec(await readSql('../../supabase/migrations/202612210001_fs03_supabase_storage.sql'));

  await db.query('insert into auth.users(id) values ($1), ($2), ($3), ($4)', [OWNER, OTHER, LOCKED, ADMIN]);
  await db.query(
    `insert into public.nguoi_dung(ma_nd, ten_hien_thi, vai_tro, trang_thai) values
      ($1, 'Owner', 'USER', 'ACTIVE'),
      ($2, 'Other', 'USER', 'ACTIVE'),
      ($3, 'Locked', 'USER', 'LOCKED'),
      ($4, 'Admin', 'ADMIN', 'ACTIVE')`,
    [OWNER, OTHER, LOCKED, ADMIN]
  );
  await db.exec("insert into public.mon_an(ma_mon, ten_mon, trang_thai) values (1, 'Phở bò', 'ACTIVE');");
  await db.query(
    "insert into public.quan_an(ma_quan, ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do) values (10, $1, 'Quán Phở', '123 Đường A', 10.77, 106.7)",
    [OWNER]
  );
  await db.query(
    `insert into public.bai_dang(ma_bai, ma_tac_gia, loai_bai, ma_quan, tieu_de, noi_dung, trang_thai)
     values (50, $1, 'REVIEW', 10, 'Đánh giá quán phở', 'Nước dùng đậm đà', 'PUBLIC')`,
    [OWNER]
  );
}, 30000);

beforeEach(async () => {
  await db.exec('begin');
});

afterEach(async () => {
  await db.exec('rollback');
});

afterAll(async () => {
  await db?.close();
});

describe('FS03 Supabase Storage buckets, RLS policies, and attachment RPCs', () => {
  it('provisions avatars (public, images only) and post-media (private, images + mp4) buckets', async () => {
    const { rows } = await db.query(
      'select id, public, file_size_limit::int as limit_bytes, allowed_mime_types from storage.buckets order by id'
    );
    expect(rows).toEqual([
      {
        id: 'avatars',
        public: true,
        limit_bytes: 5242880,
        allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp']
      },
      {
        id: 'post-media',
        public: false,
        limit_bytes: 26214400,
        allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
      }
    ]);
  });

  it('prevents other users and locked accounts from uploading or overwriting files', async () => {
    const ownerAvatar = `${OWNER}/avatar-1.jpg`;
    const ownerPhoto = `${OWNER}/photo-1.webp`;

    await useIdentity(OWNER);
    await db.query("insert into storage.objects(bucket_id, name, owner) values ('avatars', $1, $2)", [ownerAvatar, OWNER]);
    await db.query("insert into storage.objects(bucket_id, name, owner) values ('post-media', $1, $2)", [ownerPhoto, OWNER]);

    // Avatars bucket rejects video extensions via RLS check
    await db.exec('savepoint sp_avatar_video');
    await expect(
      db.query("insert into storage.objects(bucket_id, name, owner) values ('avatars', $1, $2)", [`${OWNER}/clip.mp4`, OWNER])
    ).rejects.toMatchObject({ code: '42501' });
    await db.exec('rollback to savepoint sp_avatar_video');

    // Other user cannot insert under OWNER's folder
    await useIdentity(OTHER);
    await db.exec('savepoint sp_other_insert');
    await expect(
      db.query("insert into storage.objects(bucket_id, name, owner) values ('post-media', $1, $2)", [`${OWNER}/hijack.png`, OTHER])
    ).rejects.toMatchObject({ code: '42501' });
    await db.exec('rollback to savepoint sp_other_insert');

    // Other user cannot overwrite (UPDATE) or delete OWNER's objects
    const updateRes = await db.query("update storage.objects set name = $1 where bucket_id = 'post-media' and name = $2 returning name", [
      `${OTHER}/stolen.webp`,
      ownerPhoto
    ]);
    expect(updateRes.rows).toEqual([]);

    const delRes = await db.query("delete from storage.objects where bucket_id = 'post-media' and name = $1 returning name", [ownerPhoto]);
    expect(delRes.rows).toEqual([]);

    // Even OWNER cannot UPDATE (overwrite in place) because objects are immutable
    await useIdentity(OWNER);
    const ownerUpdate = await db.query("update storage.objects set name = $1 where bucket_id = 'avatars' and name = $2 returning name", [
      `${OWNER}/avatar-2.jpg`,
      ownerAvatar
    ]);
    expect(ownerUpdate.rows).toEqual([]);

    // Locked account cannot upload even to its own prefix
    await useIdentity(LOCKED);
    await db.exec('savepoint sp_locked_upload');
    await expect(
      db.query("insert into storage.objects(bucket_id, name, owner) values ('avatars', $1, $2)", [`${LOCKED}/avatar.jpg`, LOCKED])
    ).rejects.toMatchObject({ code: '42501' });
    await db.exec('rollback to savepoint sp_locked_upload');
  });

  it('enforces post-media visibility strictly according to post status', async () => {
    const photoPath = `${OWNER}/dish-1.jpg`;
    await useIdentity(OWNER);
    await db.query("insert into storage.objects(bucket_id, name, owner) values ('post-media', $1, $2)", [photoPath, OWNER]);

    // Before attaching to a PUBLIC post: owner can read, anon & other user cannot
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([{ name: photoPath }]);

    await useIdentity('', 'anon');
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([]);

    await useIdentity(OTHER);
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([]);

    // Create a PUBLIC recipe post with the attachment
    await useIdentity(OWNER);
    const { rows: [created] } = await db.query(
      'select public.create_post_with_recipe($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb) as post',
      [
        1,
        'Phở bò gia truyền',
        'Công thức ngon',
        JSON.stringify([{ name: 'Thịt bò', quantity: 500, unit: 'g', role: 'PRIMARY' }]),
        JSON.stringify([{ content: 'Ninh xương' }]),
        JSON.stringify([{ path: photoPath, type: 'IMAGE' }])
      ]
    );
    expect(created.post.attachments).toEqual([
      expect.objectContaining({ path: photoPath, type: 'IMAGE', order: 0 })
    ]);

    // Now anon and OTHER can read the storage object and see it in get_public_post / get_public_posts
    await useIdentity('', 'anon');
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([{ name: photoPath }]);
    const { rows: [detail] } = await db.query('select public.get_public_post($1) as post', [created.post.id]);
    expect(detail.post.attachments).toHaveLength(1);
    expect(detail.post.attachments[0].path).toBe(photoPath);

    const { rows: [feed] } = await db.query('select public.get_public_posts(1, 20) as feed');
    expect(feed.feed.data[0].attachments).toHaveLength(1);

    // Hide the post as admin -> anon & OTHER immediately lose access to the storage object, while owner & admin retain access
    await useIdentity(ADMIN);
    await db.query("update public.bai_dang set trang_thai = 'HIDDEN' where ma_bai = $1", [created.post.id]);

    await useIdentity('', 'anon');
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([]);

    await useIdentity(OTHER);
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([]);

    await useIdentity(OWNER);
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([{ name: photoPath }]);

    await useIdentity(ADMIN);
    expect((await db.query("select name from storage.objects where bucket_id = 'post-media'")).rows).toEqual([{ name: photoPath }]);
  });

  it('blocks attaching another user storage path or mismatched media type in tep_dinh_kem and supports attach_post_media for reviews', async () => {
    // OTHER cannot create a recipe post referencing OWNER's storage path
    await useIdentity(OTHER);
    await db.exec('savepoint sp_hijack_path');
    await expect(
      db.query(
        'select public.create_post_with_recipe($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)',
        [
          1,
          'Phở bò',
          'Nội dung',
          JSON.stringify([{ name: 'Thịt bò', quantity: 500, unit: 'g', role: 'PRIMARY' }]),
          JSON.stringify([{ content: 'Bước 1' }]),
          JSON.stringify([{ path: `${OWNER}/secret.jpg`, type: 'IMAGE' }])
        ]
      )
    ).rejects.toThrow('ERR_INVALID_ATTACHMENT');
    await db.exec('rollback to savepoint sp_hijack_path');

    // Mismatched type (mp4 marked as IMAGE) is rejected
    await useIdentity(OWNER);
    await db.exec('savepoint sp_mismatch_type');
    await expect(
      db.query('select public.attach_post_media($1, $2::jsonb)', [
        50,
        JSON.stringify([{ path: `${OWNER}/clip.mp4`, type: 'IMAGE' }])
      ])
    ).rejects.toThrow('ERR_INVALID_ATTACHMENT');
    await db.exec('rollback to savepoint sp_mismatch_type');

    // Valid image + video attach to REVIEW post (US15) succeeds
    const { rows: [attached] } = await db.query('select public.attach_post_media($1, $2::jsonb) as list', [
      50,
      JSON.stringify([
        { path: `${OWNER}/review-1.png`, type: 'IMAGE' },
        { path: `${OWNER}/review-clip.mp4`, type: 'VIDEO' }
      ])
    ]);
    expect(attached.list).toEqual([
      expect.objectContaining({ path: `${OWNER}/review-1.png`, type: 'IMAGE', order: 0 }),
      expect.objectContaining({ path: `${OWNER}/review-clip.mp4`, type: 'VIDEO', order: 1 })
    ]);

    // OTHER cannot attach to OWNER's review post
    await useIdentity(OTHER);
    await db.exec('savepoint sp_other_attach');
    await expect(
      db.query('select public.attach_post_media($1, $2::jsonb)', [
        50,
        JSON.stringify([{ path: `${OTHER}/other.jpg`, type: 'IMAGE' }])
      ])
    ).rejects.toThrow('ERR_FORBIDDEN');
    await db.exec('rollback to savepoint sp_other_attach');
  });
});
