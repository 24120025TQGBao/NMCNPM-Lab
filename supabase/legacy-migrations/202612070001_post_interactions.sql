BEGIN;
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

CREATE OR REPLACE FUNCTION public.create_post_comment(
    p_post_id bigint,
    p_content text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_comment_id bigint;
    v_created_at timestamptz;
    v_display_name text;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'ERR_UNAUTHORIZED';
    END IF;

    IF NOT app_private.active_user() THEN
        RAISE EXCEPTION 'ERR_FORBIDDEN';
    END IF;

    IF p_content IS NULL
       OR p_content !~ '[^[:space:]]'
       OR char_length(btrim(p_content)) > 2000 THEN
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

    INSERT INTO public.binh_luan (
        ma_bai,
        ma_tac_gia,
        noi_dung,
        trang_thai
    )
    VALUES (
        p_post_id,
        v_user_id,
        btrim(p_content),
        'PUBLIC'
    )
    RETURNING ma_bl, tao_luc
    INTO v_comment_id, v_created_at;

    SELECT ten_hien_thi
    INTO v_display_name
    FROM public.nguoi_dung
    WHERE ma_nd = v_user_id;

    RETURN jsonb_build_object(
        'id', v_comment_id,
        'post_id', p_post_id,
        'content', btrim(p_content),
        'author', jsonb_build_object(
            'id', v_user_id,
            'display_name', v_display_name
        ),
        'created_at', v_created_at,
        'edited_at', NULL
    );
END;
$$;

REVOKE ALL ON FUNCTION
    public.create_post_comment(bigint, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.create_post_comment(bigint, text)
TO authenticated;

CREATE OR REPLACE FUNCTION public.share_public_post(
    p_post_id bigint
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

    PERFORM 1
    FROM public.bai_dang
    WHERE ma_bai = p_post_id
      AND trang_thai = 'PUBLIC'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
    END IF;

    INSERT INTO public.luot_chia_se (
        ma_bai,
        ma_nd
    )
    VALUES (
        p_post_id,
        v_user_id
    );

    SELECT COUNT(*)
    INTO v_count
    FROM public.luot_chia_se
    WHERE ma_bai = p_post_id;

    RETURN jsonb_build_object(
        'post_id', p_post_id,
        'share_count', v_count
    );
END;
$$;

REVOKE ALL ON FUNCTION
    public.share_public_post(bigint)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.share_public_post(bigint)
TO authenticated;

COMMIT;