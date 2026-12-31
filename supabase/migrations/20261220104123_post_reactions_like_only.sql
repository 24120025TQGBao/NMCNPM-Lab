-- Restore BE19 Like-only semantics; keep the existing two-column primary key.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.cam_xuc IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.cam_xuc'::regclass AND contype = 'p'
          AND pg_get_constraintdef(oid) = 'PRIMARY KEY (ma_nd, ma_bai)'
    ) THEN
        RAISE EXCEPTION 'Expected the two-column reaction primary key before restoring Like-only';
    END IF;
    IF EXISTS (SELECT 1 FROM public.cam_xuc) THEN
        RAISE EXCEPTION 'Expected public.cam_xuc to be empty before restoring Like-only';
    END IF;
END;
$$;

ALTER TABLE public.cam_xuc DROP COLUMN IF EXISTS loai_cam_xuc;
CREATE INDEX IF NOT EXISTS cam_xuc_post_idx ON public.cam_xuc (ma_bai);

CREATE OR REPLACE FUNCTION public.set_post_reaction(
    p_post_id bigint,
    p_liked boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_count bigint;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'ERR_UNAUTHORIZED';
    END IF;

    IF NOT app_private.active_user() THEN
        RAISE EXCEPTION 'ERR_FORBIDDEN';
    END IF;

    IF p_liked IS NULL THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    PERFORM 1
    FROM public.bai_dang
    WHERE ma_bai = p_post_id
      AND trang_thai = 'PUBLIC'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
    END IF;

    IF p_liked THEN
        INSERT INTO public.cam_xuc (
            ma_nd,
            ma_bai
        )
        VALUES (
            v_user_id,
            p_post_id
        )
        ON CONFLICT (ma_nd, ma_bai)
        DO NOTHING;
    ELSE
        DELETE FROM public.cam_xuc
        WHERE ma_nd = v_user_id
          AND ma_bai = p_post_id;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM public.cam_xuc
    WHERE ma_bai = p_post_id;

    RETURN jsonb_build_object(
        'my_reaction',
        CASE WHEN p_liked THEN 'like' ELSE NULL END,
        'like_count', v_count
    );
END;
$$;

REVOKE ALL ON FUNCTION
    public.set_post_reaction(bigint, boolean)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.set_post_reaction(bigint, boolean)
TO authenticated;

-- Keep the text overload for clients already deployed against migration 004.
CREATE OR REPLACE FUNCTION public.set_post_reaction(p_post_id bigint, p_value text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
    IF p_value IS NOT NULL AND p_value <> 'like' THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;
    RETURN public.set_post_reaction(p_post_id, p_value IS NOT NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.set_post_reaction(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_post_reaction(bigint, text) TO authenticated;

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
    'my_reaction', (SELECT 'like'::text FROM public.cam_xuc cx WHERE cx.ma_bai = b.ma_bai AND cx.ma_nd = auth.uid()),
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
