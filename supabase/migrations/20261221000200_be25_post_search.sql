BEGIN;

CREATE OR REPLACE FUNCTION public.search_public_posts(
    p_q text,
    p_type text DEFAULT 'RECIPE',
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_q text;
    v_offset bigint;
    v_result jsonb;
BEGIN
    -- 1. Chuẩn hóa từ khóa tìm kiếm.
    v_q := public.normalize_ingredient_name(p_q);

    -- 2. Validate tham số.
    IF v_q IS NULL OR char_length(v_q) NOT BETWEEN 2 AND 150 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    IF p_type IS NULL OR p_type NOT IN ('RECIPE', 'REVIEW') THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000000 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;

    v_offset := (p_page::bigint - 1) * p_limit;

    -- 3. Tìm kiếm và lọc bài đăng.
    WITH matched_posts AS (
        SELECT
            b.ma_bai,
            b.loai_bai,
            b.tieu_de,
            b.noi_dung,
            b.tao_luc,
            b.sua_luc,
            b.diem_danh_gia,
            b.gia_da_tra,

            m.ma_mon,
            m.ten_mon,

            q.ma_quan,
            q.ten_quan,

            u.ma_nd,
            u.ten_hien_thi

        FROM public.bai_dang b

        LEFT JOIN public.cong_thuc c
            ON b.loai_bai = 'RECIPE'
            AND b.ma_ct = c.ma_ct

        LEFT JOIN public.mon_an m
            ON m.ma_mon = CASE
                WHEN b.loai_bai = 'RECIPE'
                    THEN c.ma_mon
                WHEN b.loai_bai = 'REVIEW'
                    THEN b.ma_mon_da_dung
            END

        LEFT JOIN public.quan_an q
            ON b.loai_bai = 'REVIEW'
            AND b.ma_quan = q.ma_quan

        JOIN public.nguoi_dung u
            ON b.ma_tac_gia = u.ma_nd

        WHERE b.trang_thai = 'PUBLIC'
          AND b.loai_bai = p_type

          -- RECIPE phải có công thức và món tương ứng.
          -- REVIEW chỉ hiển thị nếu quán đang ACTIVE.
          AND (
              (
                  b.loai_bai = 'RECIPE'
                  AND c.ma_ct IS NOT NULL
                  AND m.ma_mon IS NOT NULL
              )
              OR
              (
                  b.loai_bai = 'REVIEW'
                  AND q.trang_thai = 'ACTIVE'
              )
          )

          -- Tìm theo tiêu đề, nội dung, tên món hoặc tên quán.
          AND (
              strpos(
                  public.normalize_ingredient_name(b.tieu_de),
                  v_q
              ) > 0

              OR strpos(
                  public.normalize_ingredient_name(b.noi_dung),
                  v_q
              ) > 0

              OR strpos(
                  public.normalize_ingredient_name(m.ten_mon),
                  v_q
              ) > 0

              OR strpos(
                  public.normalize_ingredient_name(q.ten_quan),
                  v_q
              ) > 0
          )
    ),

    -- 4. Sắp xếp và phân trang sau khi lọc.
    paginated_posts AS (
        SELECT *
        FROM matched_posts
        ORDER BY tao_luc DESC, ma_bai DESC
        LIMIT p_limit
        OFFSET v_offset
    )

    -- 5. Xây dựng JSON response.
    SELECT jsonb_build_object(
        'total', (
            SELECT count(*)
            FROM matched_posts
        ),

        'data', coalesce((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', p.ma_bai,
                    'type', p.loai_bai,
                    'title', p.tieu_de,
                    'content', p.noi_dung,
                    'created_at', p.tao_luc,
                    'edited_at', p.sua_luc,

                    'rating', p.diem_danh_gia,
                    'price_paid', p.gia_da_tra,

                    'dish', CASE
                        WHEN p.ma_mon IS NOT NULL THEN
                            jsonb_build_object(
                                'id', p.ma_mon,
                                'name', p.ten_mon
                            )
                        ELSE NULL
                    END,

                    'restaurant', CASE
                        WHEN p.ma_quan IS NOT NULL THEN
                            jsonb_build_object(
                                'id', p.ma_quan,
                                'name', p.ten_quan
                            )
                        ELSE NULL
                    END,

                    'author', jsonb_build_object(
                        'id', p.ma_nd,
                        'display_name', p.ten_hien_thi
                    ),

                    'like_count', (
                        SELECT count(*)
                        FROM public.cam_xuc cx
                        WHERE cx.ma_bai = p.ma_bai
                    ),

                    'comment_count', (
                        SELECT count(*)
                        FROM public.binh_luan bl
                        WHERE bl.ma_bai = p.ma_bai
                          AND bl.trang_thai = 'PUBLIC'
                    ),

                    'share_count', (
                        SELECT count(*)
                        FROM public.luot_chia_se cs
                        WHERE cs.ma_bai = p.ma_bai
                    )
                )
                ORDER BY p.tao_luc DESC, p.ma_bai DESC
            )
            FROM paginated_posts p
        ), '[]'::jsonb)
    )
    INTO v_result;

    RETURN v_result;
END;
$$;

-- 6. Phân quyền thực thi RPC.
REVOKE ALL ON FUNCTION public.search_public_posts(
    text, text, integer, integer
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.search_public_posts(
    text, text, integer, integer
) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;