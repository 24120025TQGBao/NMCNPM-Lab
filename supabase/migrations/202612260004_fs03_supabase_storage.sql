-- FS03: Supabase Storage buckets, RLS policies, tep_dinh_kem path guards, and post attachment RPCs.
-- Satisfies QĐ 5.8, US22 (avatars), US14 (recipe post media), US15 (review post media).
-- Approved & numbered by DB owner after 202612260003.
BEGIN;

-- 1. Helper functions in app_private
--    Path convention: <owner_uuid>/<unique_filename>.<ext>
--    Prevents path traversal, cross-user path spoofing, and disallowed extensions.
CREATE OR REPLACE FUNCTION app_private.valid_storage_object_path(
  object_name text,
  owner_id uuid,
  allow_video boolean DEFAULT true
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT object_name IS NOT NULL
    AND owner_id IS NOT NULL
    AND object_name !~ '(^|/)\.\.(/|$)'
    AND object_name !~ '[[:space:]\\]'
    AND (
      CASE
        WHEN allow_video THEN
          object_name ~* ('^' || owner_id::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp|mp4)$')
        ELSE
          object_name ~* ('^' || owner_id::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$')
      END
    );
$$;

CREATE OR REPLACE FUNCTION app_private.storage_path_matches_type(
  object_name text,
  media_type text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT object_name IS NOT NULL
    AND (
      (media_type = 'IMAGE' AND object_name ~* '\.(jpg|jpeg|png|webp)$')
      OR (media_type = 'VIDEO' AND object_name ~* '\.mp4$')
    );
$$;

CREATE OR REPLACE FUNCTION app_private.can_read_post_media_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT app_private.is_admin()
    OR (
      app_private.active_user()
      AND position('/' IN coalesce(object_name, '')) > 0
      AND split_part(object_name, '/', 1) = auth.uid()::text
    )
    OR EXISTS (
      SELECT 1
      FROM public.tep_dinh_kem t
      WHERE t.duong_dan_storage = object_name
        AND app_private.read_attachment(t.ma_bai, t.ma_bl)
    );
$$;

REVOKE ALL ON FUNCTION app_private.valid_storage_object_path(text, uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION app_private.storage_path_matches_type(text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION app_private.can_read_post_media_object(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.valid_storage_object_path(text, uuid, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.storage_path_matches_type(text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.can_read_post_media_object(text) TO anon, authenticated, service_role;

-- 2. Storage buckets and RLS policies on storage.objects
--    Guarded so non-Storage local PGlite test harnesses can still replay the full
--    migration chain; always runs on hosted Supabase and FS03 Storage DB tests.
--    Notice: NO UPDATE policy is granted to anon/authenticated on either bucket,
--    making uploaded objects immutable and guaranteeing no one can overwrite an existing file.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL
     AND to_regclass('storage.objects') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      (
        'avatars',
        'avatars',
        true,
        5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
      ),
      (
        'post-media',
        'post-media',
        false,
        26214400,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
      )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

    DROP POLICY IF EXISTS "fs03_avatars_select" ON storage.objects;
    DROP POLICY IF EXISTS "fs03_avatars_insert" ON storage.objects;
    DROP POLICY IF EXISTS "fs03_avatars_delete" ON storage.objects;
    DROP POLICY IF EXISTS "fs03_post_media_select" ON storage.objects;
    DROP POLICY IF EXISTS "fs03_post_media_insert" ON storage.objects;
    DROP POLICY IF EXISTS "fs03_post_media_delete" ON storage.objects;

    CREATE POLICY "fs03_avatars_select"
      ON storage.objects
      FOR SELECT
      TO anon, authenticated
      USING (bucket_id = 'avatars');

    CREATE POLICY "fs03_avatars_insert"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'avatars'
        AND app_private.active_user()
        AND app_private.valid_storage_object_path(name, auth.uid(), false)
      );

    CREATE POLICY "fs03_avatars_delete"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'avatars'
        AND app_private.active_user()
        AND position('/' IN coalesce(name, '')) > 0
        AND split_part(name, '/', 1) = auth.uid()::text
      );

    CREATE POLICY "fs03_post_media_select"
      ON storage.objects
      FOR SELECT
      TO anon, authenticated
      USING (
        bucket_id = 'post-media'
        AND app_private.can_read_post_media_object(name)
      );

    CREATE POLICY "fs03_post_media_insert"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'post-media'
        AND app_private.active_user()
        AND app_private.valid_storage_object_path(name, auth.uid(), true)
      );

    CREATE POLICY "fs03_post_media_delete"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'post-media'
        AND app_private.active_user()
        AND position('/' IN coalesce(name, '')) > 0
        AND split_part(name, '/', 1) = auth.uid()::text
      );
  ELSE
    RAISE NOTICE 'storage schema absent: skipped storage.buckets/storage.objects policies';
  END IF;
END;
$$;

-- 3. Guard public.tep_dinh_kem against invalid storage paths, type mismatch, and cross-user path hijacking
CREATE OR REPLACE FUNCTION app_private.validate_attachment_storage_path()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF NEW.ma_bai IS NOT NULL THEN
    SELECT ma_tac_gia INTO v_owner FROM public.bai_dang WHERE ma_bai = NEW.ma_bai;
  ELSIF NEW.ma_bl IS NOT NULL THEN
    SELECT ma_tac_gia INTO v_owner FROM public.binh_luan WHERE ma_bl = NEW.ma_bl;
  END IF;

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Attachment target not found' USING ERRCODE = '23503';
  END IF;

  IF NOT app_private.valid_storage_object_path(NEW.duong_dan_storage, v_owner, true) THEN
    RAISE EXCEPTION 'Invalid or unauthorized attachment storage path' USING ERRCODE = '23514';
  END IF;

  IF NOT app_private.storage_path_matches_type(NEW.duong_dan_storage, NEW.loai_tep) THEN
    RAISE EXCEPTION 'Attachment media type does not match storage path extension' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_attachment_storage_path ON public.tep_dinh_kem;
CREATE TRIGGER trg_validate_attachment_storage_path
  BEFORE INSERT OR UPDATE OF ma_bai, ma_bl, duong_dan_storage, loai_tep
  ON public.tep_dinh_kem
  FOR EACH ROW
  EXECUTE FUNCTION app_private.validate_attachment_storage_path();

-- 4. Update create_post_with_recipe to accept optional p_attachments and persist into tep_dinh_kem
--    Replace 5-arg signature with 6-arg default so both 5-arg and 6-arg callers work seamlessly.
DROP FUNCTION IF EXISTS public.create_post_with_recipe(bigint, text, text, jsonb, jsonb);

CREATE OR REPLACE FUNCTION public.create_post_with_recipe(
  p_dish_id bigint,
  p_title text,
  p_content text,
  p_ingredients jsonb,
  p_steps jsonb,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_ct bigint;
  v_post bigint;
  v_item jsonb;
  v_nl bigint;
  v_name text;
  v_attachments jsonb := coalesce(p_attachments, '[]'::jsonb);
  v_att jsonb;
  v_att_idx integer := 0;
  v_att_path text;
  v_att_type text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'ERR_UNAUTHORIZED';
  END IF;

  SELECT trang_thai INTO v_status FROM public.nguoi_dung WHERE ma_nd = v_uid;
  IF v_status IS DISTINCT FROM 'ACTIVE' THEN
    RAISE EXCEPTION 'ERR_FORBIDDEN';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.mon_an WHERE ma_mon = p_dish_id AND trang_thai = 'ACTIVE') THEN
    RAISE EXCEPTION 'ERR_DISH_NOT_FOUND';
  END IF;

  IF jsonb_typeof(p_ingredients) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'ERR_PRIMARY_INGREDIENT_REQUIRED';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_ingredients) AS ingredient(item)
    WHERE item ? 'role' AND coalesce(item->>'role', '') NOT IN ('PRIMARY', 'SECONDARY')
  ) THEN
    RAISE EXCEPTION 'ERR_INGREDIENT_ROLE_INVALID';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_ingredients) AS ingredient(item)
    WHERE item->>'role' = 'PRIMARY'
  ) THEN
    RAISE EXCEPTION 'ERR_PRIMARY_INGREDIENT_REQUIRED';
  END IF;

  IF jsonb_typeof(v_attachments) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_attachments) > 10 THEN
    RAISE EXCEPTION 'ERR_INVALID_ATTACHMENT';
  END IF;

  FOR v_att IN SELECT e FROM jsonb_array_elements(v_attachments) AS e LOOP
    v_att_path := btrim(coalesce(v_att->>'path', ''));
    v_att_type := upper(btrim(coalesce(v_att->>'type', '')));
    IF v_att_type NOT IN ('IMAGE', 'VIDEO')
       OR NOT app_private.valid_storage_object_path(v_att_path, v_uid, true)
       OR NOT app_private.storage_path_matches_type(v_att_path, v_att_type) THEN
      RAISE EXCEPTION 'ERR_INVALID_ATTACHMENT';
    END IF;
  END LOOP;

  -- 1. Công thức
  INSERT INTO public.cong_thuc (ma_mon, ma_nguoi_tao, ten_ct)
  VALUES (p_dish_id, v_uid, p_title)
  RETURNING ma_ct INTO v_ct;

  -- 2. Nguyên liệu
  FOR v_item IN SELECT e FROM jsonb_array_elements(p_ingredients) AS e LOOP
    v_nl := NULL;

    IF nullif(v_item->>'ingredient_id', '') IS NOT NULL THEN
      SELECT ma_nl INTO v_nl FROM public.nguyen_lieu
      WHERE ma_nl = (v_item->>'ingredient_id')::bigint;
      IF v_nl IS NULL THEN
        RAISE EXCEPTION 'ERR_INGREDIENT_NOT_FOUND';
      END IF;
    ELSE
      v_name := btrim(v_item->>'name');
      IF to_regprocedure('public.resolve_ingredient(text)') IS NOT NULL THEN
        v_nl := public.resolve_ingredient(v_name);
      ELSE
        SELECT ma_nl INTO v_nl FROM public.nguyen_lieu
        WHERE lower(ten_nl) = lower(v_name) LIMIT 1;
      END IF;
      IF v_nl IS NULL THEN
        BEGIN
          INSERT INTO public.nguyen_lieu (ten_nl) VALUES (v_name)
          RETURNING ma_nl INTO v_nl;
        EXCEPTION WHEN unique_violation THEN
          IF to_regprocedure('public.resolve_ingredient(text)') IS NOT NULL THEN
            v_nl := public.resolve_ingredient(v_name);
          ELSE
            SELECT ma_nl INTO v_nl FROM public.nguyen_lieu WHERE lower(ten_nl) = lower(v_name);
          END IF;
          IF v_nl IS NULL THEN RAISE; END IF;
        END;
      END IF;
    END IF;

    BEGIN
      INSERT INTO public.ct_nguyen_lieu (ma_ct, ma_nl, so_luong, don_vi, vai_tro_nl)
      VALUES (
        v_ct,
        v_nl,
        nullif(v_item->>'quantity', '')::numeric,
        nullif(btrim(v_item->>'unit'), ''),
        coalesce(v_item->>'role', 'SECONDARY')
      );
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'ERR_INGREDIENT_DUPLICATE';
    END;
  END LOOP;

  -- 3. Các bước
  INSERT INTO public.buoc_cong_thuc (ma_ct, stt, noi_dung)
  SELECT v_ct, s.ord::int, btrim(s.val->>'content')
  FROM jsonb_array_elements(p_steps) WITH ORDINALITY AS s(val, ord);

  -- 4. Bài đăng
  INSERT INTO public.bai_dang (ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
  VALUES (
    v_uid, 'RECIPE', v_ct, p_title,
    coalesce(nullif(btrim(p_content), ''), p_title),
    'PUBLIC'
  )
  RETURNING ma_bai INTO v_post;

  -- 5. Tệp đính kèm (tep_dinh_kem)
  FOR v_att IN SELECT e FROM jsonb_array_elements(v_attachments) AS e LOOP
    INSERT INTO public.tep_dinh_kem (ma_bai, duong_dan_storage, loai_tep, thu_tu)
    VALUES (
      v_post,
      btrim(v_att->>'path'),
      upper(btrim(v_att->>'type')),
      v_att_idx
    );
    v_att_idx := v_att_idx + 1;
  END LOOP;

  -- 6. Trả về bài vừa tạo
  RETURN (
    SELECT jsonb_build_object(
      'id', b.ma_bai,
      'title', b.tieu_de,
      'content', b.noi_dung,
      'created_at', b.tao_luc,
      'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
      'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi, 'avatar_url', u.anh_dai_dien),
      'ingredients', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'ingredient_id', n.ma_nl,
                 'name', n.ten_nl,
                 'quantity', ci.so_luong,
                 'unit', ci.don_vi,
                 'role', ci.vai_tro_nl
               ) ORDER BY ci.vai_tro_nl, n.ten_nl), '[]'::jsonb)
        FROM public.ct_nguyen_lieu ci
        JOIN public.nguyen_lieu n ON n.ma_nl = ci.ma_nl
        WHERE ci.ma_ct = v_ct
      ),
      'steps', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'order', s.stt,
                 'content', s.noi_dung
               ) ORDER BY s.stt), '[]'::jsonb)
        FROM public.buoc_cong_thuc s
        WHERE s.ma_ct = v_ct
      ),
      'attachments', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'id', t.ma_tep,
                 'path', t.duong_dan_storage,
                 'type', t.loai_tep,
                 'order', t.thu_tu
               ) ORDER BY t.thu_tu, t.ma_tep), '[]'::jsonb)
        FROM public.tep_dinh_kem t
        WHERE t.ma_bai = b.ma_bai
      )
    )
    FROM public.bai_dang b
    JOIN public.mon_an m ON m.ma_mon = p_dish_id
    JOIN public.nguoi_dung u ON u.ma_nd = b.ma_tac_gia
    WHERE b.ma_bai = v_post
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_post_with_recipe(bigint, text, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_post_with_recipe(bigint, text, text, jsonb, jsonb, jsonb) TO authenticated;

-- 5. Reusable RPC for attaching media to ANY owned post (both RECIPE US14 and REVIEW US15)
CREATE OR REPLACE FUNCTION public.attach_post_media(
  p_post_id bigint,
  p_attachments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author uuid;
  v_status text;
  v_existing_count integer;
  v_next_order integer;
  v_att jsonb;
  v_att_path text;
  v_att_type text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'ERR_UNAUTHORIZED';
  END IF;

  IF NOT app_private.active_user() THEN
    RAISE EXCEPTION 'ERR_FORBIDDEN';
  END IF;

  SELECT ma_tac_gia, trang_thai
  INTO v_author, v_status
  FROM public.bai_dang
  WHERE ma_bai = p_post_id
  FOR UPDATE;

  IF NOT FOUND OR v_status = 'DELETED' THEN
    RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
  END IF;

  IF v_author IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'ERR_FORBIDDEN';
  END IF;

  IF jsonb_typeof(p_attachments) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_attachments) < 1 THEN
    RAISE EXCEPTION 'ERR_INVALID_ATTACHMENT';
  END IF;

  SELECT count(*)::int, coalesce(max(thu_tu) + 1, 0)::int
  INTO v_existing_count, v_next_order
  FROM public.tep_dinh_kem
  WHERE ma_bai = p_post_id;

  IF v_existing_count + jsonb_array_length(p_attachments) > 10 THEN
    RAISE EXCEPTION 'ERR_INVALID_ATTACHMENT';
  END IF;

  FOR v_att IN SELECT e FROM jsonb_array_elements(p_attachments) AS e LOOP
    v_att_path := btrim(coalesce(v_att->>'path', ''));
    v_att_type := upper(btrim(coalesce(v_att->>'type', '')));
    IF v_att_type NOT IN ('IMAGE', 'VIDEO')
       OR NOT app_private.valid_storage_object_path(v_att_path, v_uid, true)
       OR NOT app_private.storage_path_matches_type(v_att_path, v_att_type) THEN
      RAISE EXCEPTION 'ERR_INVALID_ATTACHMENT';
    END IF;

    INSERT INTO public.tep_dinh_kem (ma_bai, duong_dan_storage, loai_tep, thu_tu)
    VALUES (p_post_id, v_att_path, v_att_type, v_next_order);
    v_next_order := v_next_order + 1;
  END LOOP;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', t.ma_tep,
      'path', t.duong_dan_storage,
      'type', t.loai_tep,
      'order', t.thu_tu
    ) ORDER BY t.thu_tu, t.ma_tep), '[]'::jsonb)
    FROM public.tep_dinh_kem t
    WHERE t.ma_bai = p_post_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.attach_post_media(bigint, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.attach_post_media(bigint, jsonb) TO authenticated;

-- 6. Update public post readers to include ordered attachments (and author avatar_url)
CREATE OR REPLACE FUNCTION public.get_public_posts(p_page int, p_limit int)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM public.bai_dang WHERE loai_bai = 'RECIPE' AND trang_thai = 'PUBLIC'),
    'data', coalesce((
      SELECT jsonb_agg(p.item ORDER BY p.tao_luc DESC, p.ma_bai DESC)
      FROM (
        SELECT b.ma_bai, b.tao_luc, jsonb_build_object(
          'id', b.ma_bai, 'title', b.tieu_de, 'created_at', b.tao_luc,
          'like_count', (SELECT count(*) FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai),
          'comment_count', (SELECT count(*) FROM public.binh_luan bl WHERE bl.ma_bai = b.ma_bai AND bl.trang_thai = 'PUBLIC'),
          'share_count', (SELECT count(*) FROM public.luot_chia_se cs WHERE cs.ma_bai = b.ma_bai),
          'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
          'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi, 'avatar_url', u.anh_dai_dien),
          'attachments', (
            SELECT coalesce(jsonb_agg(jsonb_build_object(
              'id', t.ma_tep, 'path', t.duong_dan_storage, 'type', t.loai_tep, 'order', t.thu_tu
            ) ORDER BY t.thu_tu, t.ma_tep), '[]'::jsonb)
            FROM public.tep_dinh_kem t WHERE t.ma_bai = b.ma_bai
          )
        ) AS item
        FROM public.bai_dang b
        JOIN public.cong_thuc c ON c.ma_ct = b.ma_ct
        JOIN public.mon_an m ON m.ma_mon = c.ma_mon
        JOIN public.nguoi_dung u ON u.ma_nd = b.ma_tac_gia
        WHERE b.loai_bai = 'RECIPE' AND b.trang_thai = 'PUBLIC'
        ORDER BY b.tao_luc DESC, b.ma_bai DESC
        LIMIT least(greatest(coalesce(p_limit,20),1),50)
        OFFSET (greatest(coalesce(p_page,1),1)::bigint-1)*least(greatest(coalesce(p_limit,20),1),50)
      ) p
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_public_post(p_id bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', b.ma_bai, 'title', b.tieu_de, 'content', b.noi_dung, 'created_at', b.tao_luc,
    'like_count', (SELECT count(*) FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai),
    'comment_count', (SELECT count(*) FROM public.binh_luan bl WHERE bl.ma_bai = b.ma_bai AND bl.trang_thai = 'PUBLIC'),
    'share_count', (SELECT count(*) FROM public.luot_chia_se cs WHERE cs.ma_bai = b.ma_bai),
    'my_reaction', (SELECT 'like'::text FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai AND cx.ma_nd = auth.uid()),
    'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
    'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi, 'avatar_url', u.anh_dai_dien),
    'ingredients', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'ingredient_id', n.ma_nl, 'name', n.ten_nl, 'quantity', ci.so_luong,
        'unit', ci.don_vi, 'role', ci.vai_tro_nl
      ) ORDER BY ci.vai_tro_nl, n.ten_nl), '[]'::jsonb)
      FROM public.ct_nguyen_lieu ci JOIN public.nguyen_lieu n ON n.ma_nl = ci.ma_nl WHERE ci.ma_ct = b.ma_ct
    ),
    'steps', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('order', s.stt, 'content', s.noi_dung) ORDER BY s.stt), '[]'::jsonb)
      FROM public.buoc_cong_thuc s WHERE s.ma_ct = b.ma_ct
    ),
    'attachments', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', t.ma_tep, 'path', t.duong_dan_storage, 'type', t.loai_tep, 'order', t.thu_tu
      ) ORDER BY t.thu_tu, t.ma_tep), '[]'::jsonb)
      FROM public.tep_dinh_kem t WHERE t.ma_bai = b.ma_bai
    )
  )
  FROM public.bai_dang b
  JOIN public.cong_thuc c ON c.ma_ct = b.ma_ct
  JOIN public.mon_an m ON m.ma_mon = c.ma_mon
  JOIN public.nguoi_dung u ON u.ma_nd = b.ma_tac_gia
  WHERE b.ma_bai = p_id AND b.loai_bai = 'RECIPE' AND b.trang_thai = 'PUBLIC';
$$;

REVOKE ALL ON FUNCTION public.get_public_posts(int, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_post(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_posts(int, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_post(bigint) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
