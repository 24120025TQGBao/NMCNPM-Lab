-- Requires the integrated community schema with parent_id and like-only cam_xuc.
BEGIN;
-- Fail closed on the legacy reaction schema rather than silently counting dislikes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = 'public.cam_xuc'::regclass AND c.contype = 'p'
      AND (SELECT array_agg(a.attname::text ORDER BY k.ord)
           FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum)
          = ARRAY['ma_nd','ma_bai']::text[]
  ) OR EXISTS (
    SELECT 1 FROM pg_attribute WHERE attrelid='public.cam_xuc'::regclass
      AND attname='loai_cam_xuc' AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'BE19 requires the like-only cam_xuc schema';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.create_post_comment(bigint, text);
CREATE OR REPLACE FUNCTION public.create_post_comment(
    p_post_id bigint, p_content text, p_parent_id bigint DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_comment_id bigint;
    v_created_at timestamptz;
    v_display_name text;
BEGIN
    IF v_user_id IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
    IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
    IF p_content IS NULL OR p_content !~ '[^[:space:]]' OR char_length(btrim(p_content)) > 2000 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;
    PERFORM 1 FROM public.bai_dang WHERE ma_bai = p_post_id AND trang_thai = 'PUBLIC' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'ERR_POST_NOT_FOUND'; END IF;
    IF p_parent_id IS NOT NULL THEN
        PERFORM 1 FROM public.binh_luan
        WHERE ma_bl = p_parent_id AND ma_bai = p_post_id AND trang_thai = 'PUBLIC' FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'ERR_INVALID_PARENT'; END IF;
    END IF;
    INSERT INTO public.binh_luan (ma_bai, ma_tac_gia, noi_dung, trang_thai, parent_id)
    VALUES (p_post_id, v_user_id, btrim(p_content), 'PUBLIC', p_parent_id)
    RETURNING ma_bl, tao_luc INTO v_comment_id, v_created_at;
    SELECT ten_hien_thi INTO v_display_name FROM public.nguoi_dung WHERE ma_nd = v_user_id;
    RETURN jsonb_build_object(
        'id', v_comment_id, 'post_id', p_post_id, 'parent_id', p_parent_id,
        'content', btrim(p_content), 'author', jsonb_build_object('id', v_user_id, 'display_name', v_display_name),
        'created_at', v_created_at, 'edited_at', NULL
    );
END;
$$;
REVOKE ALL ON FUNCTION public.create_post_comment(bigint,text,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_post_comment(bigint,text,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_post_comments(
    p_post_id bigint, p_page integer, p_limit integer
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT jsonb_build_object(
        'total', (SELECT count(*) FROM public.binh_luan c
                  WHERE c.ma_bai = p_post_id AND c.trang_thai = 'PUBLIC'),
        'data', coalesce((
            SELECT jsonb_agg(x.item ORDER BY x.tao_luc, x.ma_bl)
            FROM (
                SELECT c.ma_bl, c.tao_luc, jsonb_build_object(
                    'id', c.ma_bl, 'post_id', c.ma_bai,
                    'parent_id', c.parent_id, 'content', c.noi_dung,
                    'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
                    'created_at', c.tao_luc, 'edited_at', c.sua_luc
                ) AS item
                FROM public.binh_luan c
                JOIN public.nguoi_dung u ON u.ma_nd = c.ma_tac_gia
                WHERE c.ma_bai = p_post_id AND c.trang_thai = 'PUBLIC'
                ORDER BY c.tao_luc, c.ma_bl
                LIMIT least(greatest(coalesce(p_limit,20),1),50)
                OFFSET (greatest(coalesce(p_page,1),1)::bigint-1)*least(greatest(coalesce(p_limit,20),1),50)
            ) x
        ), '[]'::jsonb)
    ) WHERE EXISTS (SELECT 1 FROM public.bai_dang b
                    WHERE b.ma_bai = p_post_id AND b.trang_thai = 'PUBLIC');
$$;
REVOKE ALL ON FUNCTION public.get_public_post_comments(bigint, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_post_comments(bigint, integer, integer) TO anon, authenticated;

CREATE INDEX IF NOT EXISTS be19_reactions_by_post ON public.cam_xuc(ma_bai);
CREATE INDEX IF NOT EXISTS be19_public_comments_by_post ON public.binh_luan(ma_bai,tao_luc,ma_bl) WHERE trang_thai='PUBLIC';
-- shares_by_post (ma_bai, tao_luc) is already provided by DB15.
-- Danh sách bài công khai, mới nhất trước, có phân trang.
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
          'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi)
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

-- Chi tiết một bài công khai; trả null nếu không tồn tại hoặc không công khai.
CREATE OR REPLACE FUNCTION public.get_public_post(p_id bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', b.ma_bai, 'title', b.tieu_de, 'content', b.noi_dung, 'created_at', b.tao_luc,
    'like_count', (SELECT count(*) FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai),
    'comment_count', (SELECT count(*) FROM public.binh_luan bl WHERE bl.ma_bai = b.ma_bai AND bl.trang_thai = 'PUBLIC'),
    'share_count', (SELECT count(*) FROM public.luot_chia_se cs WHERE cs.ma_bai = b.ma_bai),
    'my_reaction', CASE WHEN EXISTS (
      SELECT 1 FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai AND cx.ma_nd = auth.uid()
    ) THEN 'like' ELSE NULL END,
    'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
    'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
    'ingredients', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'ingredient_id', n.ma_nl, 'name', n.ten_nl, 'quantity', ci.so_luong,
        'unit', ci.don_vi, 'role', ci.vai_tro_nl
      ) ORDER BY ci.vai_tro_nl, n.ten_nl), '[]'::jsonb)
      FROM public.ct_nguyen_lieu ci JOIN public.nguyen_lieu n ON n.ma_nl = ci.ma_nl
      WHERE ci.ma_ct = b.ma_ct
    ),
    'steps', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('order', s.stt, 'content', s.noi_dung) ORDER BY s.stt), '[]'::jsonb)
      FROM public.buoc_cong_thuc s WHERE s.ma_ct = b.ma_ct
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
