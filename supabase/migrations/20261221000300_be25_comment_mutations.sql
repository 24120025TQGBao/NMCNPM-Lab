BEGIN;

-- Kiểm tra quyền truy cập và khóa bình luận trước khi cập nhật.
CREATE OR REPLACE FUNCTION app_private.get_own_comment_for_update(
    p_post_id bigint,
    p_comment_id bigint
)
RETURNS public.binh_luan
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_status text;
    v_comment public.binh_luan;
BEGIN
    -- Kiểm tra đăng nhập.
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'ERR_UNAUTHORIZED';
    END IF;

    -- Kiểm tra trạng thái tài khoản.
    SELECT trang_thai
    INTO v_status
    FROM public.nguoi_dung
    WHERE ma_nd = v_uid
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ERR_PROFILE_NOT_FOUND';
    END IF;

    IF v_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'ERR_FORBIDDEN';
    END IF;

    -- Kiểm tra bài đăng còn công khai.
    PERFORM 1
    FROM public.bai_dang b
    WHERE b.ma_bai = p_post_id
      AND b.trang_thai = 'PUBLIC'
      AND (
          b.loai_bai = 'RECIPE'
          OR (
              b.loai_bai = 'REVIEW'
              AND EXISTS (
                  SELECT 1
                  FROM public.quan_an q
                  WHERE q.ma_quan = b.ma_quan
                    AND q.trang_thai = 'ACTIVE'
              )
          )
      )
    FOR SHARE OF b;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
    END IF;

    -- Tìm bình luận thuộc đúng bài đăng.
    SELECT *
    INTO v_comment
    FROM public.binh_luan
    WHERE ma_bl = p_comment_id
      AND ma_bai = p_post_id
      AND trang_thai = 'PUBLIC'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ERR_COMMENT_NOT_FOUND';
    END IF;

    -- Chỉ tác giả mới có quyền sửa hoặc xóa.
    IF v_comment.ma_tac_gia <> v_uid THEN
        RAISE EXCEPTION 'ERR_FORBIDDEN';
    END IF;

    RETURN v_comment;
END;
$$;


-- RPC sửa bình luận.
CREATE OR REPLACE FUNCTION public.update_post_comment(
    p_post_id bigint,
    p_comment_id bigint,
    p_content text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_comment public.binh_luan;
    v_display_name text;
    v_content text;
BEGIN
    v_comment := app_private.get_own_comment_for_update(
        p_post_id,
        p_comment_id
    );

    v_content := btrim(p_content);

    -- Kiểm tra nội dung.
    IF v_content IS NULL
       OR v_content !~ '[^[:space:]]'
       OR char_length(v_content) > 2000 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    -- Chỉ cập nhật nội dung và thời điểm sửa.
    UPDATE public.binh_luan
    SET noi_dung = v_content,
        sua_luc = clock_timestamp()
    WHERE ma_bl = v_comment.ma_bl
    RETURNING * INTO v_comment;

    SELECT ten_hien_thi
    INTO v_display_name
    FROM public.nguoi_dung
    WHERE ma_nd = v_comment.ma_tac_gia;

    RETURN jsonb_build_object(
        'id', v_comment.ma_bl,
        'post_id', v_comment.ma_bai,
        'parent_id', v_comment.parent_id,
        'content', v_comment.noi_dung,

        'author', jsonb_build_object(
            'id', v_comment.ma_tac_gia,
            'display_name', v_display_name
        ),

        'created_at', v_comment.tao_luc,
        'edited_at', v_comment.sua_luc
    );
END;
$$;


-- RPC xóa mềm bình luận.
CREATE OR REPLACE FUNCTION public.delete_post_comment(
    p_post_id bigint,
    p_comment_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_comment public.binh_luan;
BEGIN
    v_comment := app_private.get_own_comment_for_update(
        p_post_id,
        p_comment_id
    );

    UPDATE public.binh_luan
    SET trang_thai = 'DELETED'
    WHERE ma_bl = v_comment.ma_bl
    RETURNING * INTO v_comment;

    RETURN jsonb_build_object(
        'id', v_comment.ma_bl,
        'post_id', v_comment.ma_bai,
        'status', v_comment.trang_thai
    );
END;
$$;


-- Hàm nội bộ không được gọi trực tiếp bởi client.
REVOKE ALL ON FUNCTION
    app_private.get_own_comment_for_update(bigint, bigint)
FROM PUBLIC, anon, authenticated, service_role;


-- Phân quyền RPC sửa bình luận.
REVOKE ALL ON FUNCTION
    public.update_post_comment(bigint, bigint, text)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.update_post_comment(bigint, bigint, text)
TO authenticated;


-- Phân quyền RPC xóa bình luận.
REVOKE ALL ON FUNCTION
    public.delete_post_comment(bigint, bigint)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.delete_post_comment(bigint, bigint)
TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;