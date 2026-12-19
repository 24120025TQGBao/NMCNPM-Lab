-- PENDING (BE23, Linh) — chờ Bảo duyệt và đánh số vào supabase/migrations/.
-- Chưa chạy trên Supabase thật. Phụ thuộc DB18: cột bai_dang.diem_danh_gia
-- (migration 202612170002_restaurant_review_score.sql, smallint, cho phép NULL, 1–5, chỉ REVIEW).
--
-- Ba RPC cho bài đánh giá quán (docs/api.md mục 10.6, 10.7, 10.12):
--   create_review_post   tạo bài REVIEW PUBLIC (ghi, authenticated)
--   get_public_reviews   danh sách đánh giá, theo quán hoặc toàn bộ (đọc, anon + authenticated)
--   get_public_review    chi tiết một bài REVIEW (đọc, anon + authenticated)
-- Không sửa get_public_posts và get_public_post (RECIPE), theo mục 10.6.
--
-- Điểm số (rating) tính ngay trong get_public_reviews, không cần view riêng:
--   summary.count   = số bài REVIEW, PUBLIC, có diem_danh_gia của quán
--   summary.average = trung bình của chính các bài đó, làm tròn 1 chữ số, NULL nếu count = 0
--   distribution    = số bài theo từng mức 1..5
-- Cùng một tập với rating.count/average của BE21 (backend/src/services/restaurants.service.js).
-- meta.total (trường total) là số bài REVIEW PUBLIC, kể cả bài cũ chưa chấm sao.
--
-- Cần Bảo lưu ý:
--  1. Cả ba hàm SECURITY DEFINER, search_path rỗng, chỉ trả display_name (không email).
--  2. Bài REVIEW của quán không còn ACTIVE bị loại khỏi mọi hàm đọc (mục 10.6).
--  3. get_public_reviews trả NULL khi quán không ACTIVE hoặc không tồn tại (backend đổi thành 404).
--     p_restaurant_id = NULL là chế độ bảng tin: mọi quán ACTIVE, có thêm restaurant trong
--     từng bài và summary = null.
--  4. create_review_post bắt buộc rating 1–5 (S4-D3) dù DB18 cho phép NULL, vì NULL chỉ dành
--     cho dữ liệu cũ. Mã lỗi ERR_* theo mẫu create_post_with_recipe.
--  5. Chưa chặn tương tác (cảm xúc, bình luận, chia sẻ) trên bài REVIEW của quán không ACTIVE;
--     các RPC tương tác hiện không phân biệt loai_bai nên dùng được cho REVIEW như RECIPE.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_reviews(
  p_restaurant_id bigint,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset bigint := greatest(coalesce(p_offset, 0), 0);
BEGIN
  IF p_restaurant_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.quan_an q WHERE q.ma_quan = p_restaurant_id AND q.trang_thai = 'ACTIVE'
  ) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'total', (
      SELECT count(*) FROM public.bai_dang b
      JOIN public.quan_an q ON q.ma_quan = b.ma_quan AND q.trang_thai = 'ACTIVE'
      WHERE b.loai_bai = 'REVIEW' AND b.trang_thai = 'PUBLIC'
        AND (p_restaurant_id IS NULL OR b.ma_quan = p_restaurant_id)
    ),
    'summary', CASE WHEN p_restaurant_id IS NULL THEN NULL ELSE (
      SELECT jsonb_build_object(
        'average', round(avg(b.diem_danh_gia), 1),
        'count', count(*),
        'distribution', jsonb_build_object(
          '1', count(*) FILTER (WHERE b.diem_danh_gia = 1),
          '2', count(*) FILTER (WHERE b.diem_danh_gia = 2),
          '3', count(*) FILTER (WHERE b.diem_danh_gia = 3),
          '4', count(*) FILTER (WHERE b.diem_danh_gia = 4),
          '5', count(*) FILTER (WHERE b.diem_danh_gia = 5)
        )
      )
      FROM public.bai_dang b
      WHERE b.ma_quan = p_restaurant_id AND b.loai_bai = 'REVIEW'
        AND b.trang_thai = 'PUBLIC' AND b.diem_danh_gia IS NOT NULL
    ) END,
    'data', coalesce((
      SELECT jsonb_agg(p.item ORDER BY p.tao_luc DESC, p.ma_bai DESC)
      FROM (
        SELECT b.ma_bai, b.tao_luc, jsonb_build_object(
          'id', b.ma_bai,
          'title', b.tieu_de,
          'content', b.noi_dung,
          'rating', b.diem_danh_gia,
          'price_paid', b.gia_da_tra,
          'dish', CASE WHEN m.ma_mon IS NULL THEN NULL
                       ELSE jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon) END,
          'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
          'like_count', (SELECT count(*) FROM public.cam_xuc cx
                         WHERE cx.ma_bai = b.ma_bai AND cx.loai_cam_xuc = 'LIKE'),
          'comment_count', (SELECT count(*) FROM public.binh_luan bl
                            WHERE bl.ma_bai = b.ma_bai AND bl.trang_thai = 'PUBLIC'),
          'created_at', b.tao_luc,
          'edited_at', b.sua_luc
        ) || CASE WHEN p_restaurant_id IS NULL
                  THEN jsonb_build_object('restaurant', jsonb_build_object('id', q.ma_quan, 'name', q.ten_quan))
                  ELSE '{}'::jsonb END AS item
        FROM public.bai_dang b
        JOIN public.quan_an q ON q.ma_quan = b.ma_quan AND q.trang_thai = 'ACTIVE'
        JOIN public.nguoi_dung u ON u.ma_nd = b.ma_tac_gia
        LEFT JOIN public.mon_an m ON m.ma_mon = b.ma_mon_da_dung
        WHERE b.loai_bai = 'REVIEW' AND b.trang_thai = 'PUBLIC'
          AND (p_restaurant_id IS NULL OR b.ma_quan = p_restaurant_id)
        ORDER BY b.tao_luc DESC, b.ma_bai DESC
        LIMIT v_limit OFFSET v_offset
      ) p
    ), '[]'::jsonb)
  );
END $$;

CREATE OR REPLACE FUNCTION public.get_public_review(p_post_id bigint)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', b.ma_bai,
    'type', 'REVIEW',
    'title', b.tieu_de,
    'content', b.noi_dung,
    'rating', b.diem_danh_gia,
    'price_paid', b.gia_da_tra,
    'restaurant', jsonb_build_object('id', q.ma_quan, 'name', q.ten_quan),
    'dish', CASE WHEN m.ma_mon IS NULL THEN NULL
                 ELSE jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon) END,
    'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
    'like_count', (SELECT count(*) FROM public.cam_xuc cx
                   WHERE cx.ma_bai = b.ma_bai AND cx.loai_cam_xuc = 'LIKE'),
    'dislike_count', (SELECT count(*) FROM public.cam_xuc cx
                      WHERE cx.ma_bai = b.ma_bai AND cx.loai_cam_xuc = 'DISLIKE'),
    'comment_count', (SELECT count(*) FROM public.binh_luan bl
                      WHERE bl.ma_bai = b.ma_bai AND bl.trang_thai = 'PUBLIC'),
    'share_count', (SELECT count(*) FROM public.luot_chia_se cs WHERE cs.ma_bai = b.ma_bai),
    'my_reaction', (SELECT lower(cx.loai_cam_xuc) FROM public.cam_xuc cx
                    WHERE cx.ma_bai = b.ma_bai AND cx.ma_nd = auth.uid()),
    'created_at', b.tao_luc,
    'edited_at', b.sua_luc
  )
  FROM public.bai_dang b
  JOIN public.quan_an q ON q.ma_quan = b.ma_quan AND q.trang_thai = 'ACTIVE'
  JOIN public.nguoi_dung u ON u.ma_nd = b.ma_tac_gia
  LEFT JOIN public.mon_an m ON m.ma_mon = b.ma_mon_da_dung
  WHERE b.ma_bai = p_post_id AND b.loai_bai = 'REVIEW' AND b.trang_thai = 'PUBLIC';
$$;

CREATE OR REPLACE FUNCTION public.create_review_post(
  p_restaurant_id bigint,
  p_rating integer,
  p_title text,
  p_content text,
  p_dish_id bigint DEFAULT NULL,
  p_price_paid numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_post bigint;
BEGIN
  -- Người đăng luôn lấy từ token (auth.uid()), không nhận từ client.
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'ERR_UNAUTHORIZED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nguoi_dung WHERE ma_nd = v_uid AND trang_thai = 'ACTIVE') THEN
    RAISE EXCEPTION 'ERR_FORBIDDEN';
  END IF;
  IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'ERR_RATING_INVALID';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.quan_an WHERE ma_quan = p_restaurant_id AND trang_thai = 'ACTIVE') THEN
    RAISE EXCEPTION 'ERR_RESTAURANT_NOT_FOUND';
  END IF;
  IF p_dish_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.mon_an WHERE ma_mon = p_dish_id AND trang_thai = 'ACTIVE') THEN
    RAISE EXCEPTION 'ERR_DISH_NOT_FOUND';
  END IF;

  INSERT INTO public.bai_dang
    (ma_tac_gia, loai_bai, ma_quan, ma_mon_da_dung, tieu_de, noi_dung, gia_da_tra, trang_thai, diem_danh_gia)
  VALUES
    (v_uid, 'REVIEW', p_restaurant_id, p_dish_id, p_title, p_content, p_price_paid, 'PUBLIC', p_rating)
  RETURNING ma_bai INTO v_post;

  RETURN public.get_public_review(v_post) - 'my_reaction' - 'like_count' - 'dislike_count'
    - 'comment_count' - 'share_count';
END $$;

REVOKE ALL ON FUNCTION public.get_public_reviews(bigint, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_public_review(bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_review_post(bigint, integer, text, text, bigint, numeric) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_reviews(bigint, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_review(bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_review_post(bigint, integer, text, text, bigint, numeric) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
