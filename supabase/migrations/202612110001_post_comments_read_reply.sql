-- QA08-B01: add comment RPC signatures omitted from the active chain.
-- Apply through the DB owner after the reviewed Sprint 3 migrations.
-- Keep the two-argument function for old clients. The third argument is required
-- (explicit NULL for a root) to avoid ambiguous RPC argument matching.
BEGIN;
CREATE OR REPLACE FUNCTION public.create_post_comment(
    p_post_id bigint, p_content text, p_parent_id bigint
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

CREATE INDEX IF NOT EXISTS be19_public_comments_by_post ON public.binh_luan(ma_bai,tao_luc,ma_bl) WHERE trang_thai='PUBLIC';
NOTIFY pgrst, 'reload schema';
COMMIT;
