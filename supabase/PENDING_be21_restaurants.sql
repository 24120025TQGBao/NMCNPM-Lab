-- PENDING (BE21, Linh) — chờ Bảo duyệt và đánh số vào supabase/migrations/.
-- Chưa chạy trên Supabase thật. Phụ thuộc DB18: không cần cột mới nào ngoài
-- baseline (chỉ dùng quan_an.ten_quan, vi_do, kinh_do, trang_thai).
--
-- find_duplicate_restaurants: mở rộng từ nearby_restaurants (baseline dòng 1312).
-- Quy tắc S4-D2 (docs/api.md mục 10.0):
--   quán KHÁC đang ACTIVE, cách vị trí truyền vào <= p_radius_metres (mặc định 100 m)
--   VÀ tên gần giống: sau khi chuẩn hóa (bỏ dấu, viết thường, gộp khoảng trắng)
--   độ tương đồng trigram >= p_min_similarity (mặc định 0,5) HOẶC tên này chứa trọn tên kia.
-- Bán kính và ngưỡng là tham số có mặc định để chỉnh được mà không sửa hàm.
-- Hàm KHÔNG thay index quan_an_exact_unique: trùng hệt vẫn do index chặn
-- (RESTAURANT_ALREADY_EXISTS). Cột is_exact chỉ để backend phân biệt hai mã lỗi
-- khi người dùng chưa gửi confirm_not_duplicate.
--
-- Cần Bảo lưu ý:
--  1. Dùng extension pg_trgm. Baseline mới có unaccent, chưa có pg_trgm; dòng
--     CREATE EXTENSION bên dưới đặt vào schema extensions như unaccent.
--  2. SECURITY INVOKER (mặc định): RLS của người gọi quyết định thấy quán nào.
--     Chỉ quán ACTIVE được xét nên quán HIDDEN của người khác không lộ.
--  3. Hai trigger cuối file vá lỗ hổng RLS: chủ quán HIDDEN tự bỏ ẩn quán và ghi thực đơn
--     của quán không ACTIVE qua PostgREST (policy chỉ kiểm tra chủ sở hữu). Admin và
--     service role/bảo trì trực tiếp vẫn đổi được.
--  4. Chỉ cấp EXECUTE cho authenticated (khác nearby_restaurants còn cấp cho anon),
--     vì chỉ luồng thêm/sửa quán của thành viên gọi hàm này.
--  5. get_restaurant_ratings(p_ids bigint[]): điểm trung bình và số bài chấm sao của nhiều
--     quán trong một lần gọi (thay cho việc backend kéo từng dòng bài REVIEW về tự cộng, vướng
--     giới hạn 1000 dòng của PostgREST). Tập tính là bài REVIEW, PUBLIC và có diem_danh_gia, nên
--     count và average cùng một tập. Quán chưa có bài nào thì không có dòng (backend trả
--     average null, count 0). SECURITY INVOKER: bài PUBLIC ai cũng đọc được qua RLS nên cấp
--     EXECUTE cho cả anon để BE22 (đọc công khai) dùng lại; filter PUBLIC viết tường minh để
--     admin hay chủ bài gọi cũng không thấy bài DELETED/DRAFT lọt vào điểm.
--     Cần DB18 (cột bai_dang.diem_danh_gia, migration 202612170002).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.find_duplicate_restaurants(
  p_lat double precision,
  p_lng double precision,
  p_name text,
  p_exclude_id bigint DEFAULT NULL,
  p_radius_metres double precision DEFAULT 100,
  p_min_similarity real DEFAULT 0.5
)
 RETURNS TABLE(
   ma_quan bigint,
   ten_quan text,
   dia_chi text,
   distance_metres double precision,
   similarity real,
   is_exact boolean
 )
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  needle text;
BEGIN
  IF p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -90 AND 90
    OR p_lng NOT BETWEEN -180 AND 180 OR p_radius_metres IS NULL OR p_radius_metres <= 0
    OR p_radius_metres = 'Infinity'::float8
    OR p_min_similarity IS NULL OR p_min_similarity < 0 OR p_min_similarity > 1 THEN
    RAISE EXCEPTION 'Valid coordinates, a positive finite radius and a similarity from 0 to 1 required'
      USING ERRCODE = '22023';
  END IF;

  needle := btrim(regexp_replace(lower(extensions.unaccent(coalesce(p_name, ''))), '\s+', ' ', 'g'));
  IF needle = '' THEN
    RAISE EXCEPTION 'Restaurant name required' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT q.ma_quan, q.ten_quan, q.dia_chi, d.metres, s.score,
         (lower(btrim(q.ten_quan)) = lower(btrim(p_name))
          AND q.vi_do = round(p_lat::numeric, 7) AND q.kinh_do = round(p_lng::numeric, 7))
  FROM public.quan_an q
  CROSS JOIN LATERAL (
    SELECT 6371000*2*asin(sqrt(least(1::float8, power(sin(radians(q.vi_do::float8 - p_lat)/2), 2)
      + cos(radians(p_lat))*cos(radians(q.vi_do::float8))*power(sin(radians(q.kinh_do::float8 - p_lng)/2), 2)))) AS metres
  ) d
  CROSS JOIN LATERAL (
    SELECT btrim(regexp_replace(lower(extensions.unaccent(q.ten_quan)), '\s+', ' ', 'g')) AS norm
  ) n
  CROSS JOIN LATERAL (
    SELECT extensions.similarity(n.norm, needle) AS score
  ) s
  WHERE q.trang_thai = 'ACTIVE'
    AND q.ma_quan IS DISTINCT FROM p_exclude_id
    AND d.metres <= p_radius_metres
    AND n.norm <> ''
    AND (s.score >= p_min_similarity
         OR position(needle IN n.norm) > 0
         OR position(n.norm IN needle) > 0)
  ORDER BY d.metres, s.score DESC, q.ma_quan;
END $function$;

REVOKE ALL ON FUNCTION public.find_duplicate_restaurants(double precision, double precision, text, bigint, double precision, real)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.find_duplicate_restaurants(double precision, double precision, text, bigint, double precision, real)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_restaurant_ratings(p_ids bigint[])
 RETURNS TABLE(
   ma_quan bigint,
   average_rating numeric,
   rating_count bigint
 )
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT b.ma_quan, round(avg(b.diem_danh_gia), 1), count(*)
  FROM public.bai_dang b
  WHERE b.ma_quan = ANY (p_ids)
    AND b.loai_bai = 'REVIEW'
    AND b.trang_thai = 'PUBLIC'
    AND b.diem_danh_gia IS NOT NULL
  GROUP BY b.ma_quan
  ORDER BY b.ma_quan;
$function$;

REVOKE ALL ON FUNCTION public.get_restaurant_ratings(bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_restaurant_ratings(bigint[])
  TO anon, authenticated;

-- Người dùng thường không được đổi trang_thai của quán đang HIDDEN (admin ẩn quán thì chỉ
-- admin hoặc người bảo trì bỏ ẩn được). Chủ quán vẫn xóa mềm quán ACTIVE của mình như cũ.
-- Cùng mẫu nhận diện với guard_restaurant_demo_metadata (DB18): service role và kết nối
-- trực tiếp không phải anon/authenticated thì được tin cậy.
CREATE OR REPLACE FUNCTION app_private.guard_hidden_restaurant_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR app_private.is_admin() THEN
    RETURN NEW;
  END IF;
  IF OLD.trang_thai = 'HIDDEN' AND NEW.trang_thai IS DISTINCT FROM OLD.trang_thai THEN
    RAISE EXCEPTION 'Only an admin can change the status of a hidden restaurant'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_hidden_restaurant_status ON public.quan_an;
CREATE TRIGGER guard_hidden_restaurant_status
  BEFORE UPDATE ON public.quan_an
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_hidden_restaurant_status();

-- Người dùng thường không được thêm, sửa hoặc xóa thực đơn của quán không ACTIVE
-- (HIDDEN do admin ẩn, hoặc DELETED). Quán không đọc được cũng bị coi là không ACTIVE.
CREATE OR REPLACE FUNCTION app_private.guard_inactive_restaurant_menu()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  shop bigint;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR app_private.is_admin() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  FOR shop IN SELECT DISTINCT x FROM unnest(ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.ma_quan END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.ma_quan END
  ]) AS x WHERE x IS NOT NULL LOOP
    IF (SELECT q.trang_thai FROM public.quan_an q WHERE q.ma_quan = shop) IS DISTINCT FROM 'ACTIVE' THEN
      RAISE EXCEPTION 'The menu of an inactive restaurant cannot be changed'
        USING ERRCODE = '42501';
    END IF;
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS guard_inactive_restaurant_menu ON public.thuc_don;
CREATE TRIGGER guard_inactive_restaurant_menu
  BEFORE INSERT OR UPDATE OR DELETE ON public.thuc_don
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_inactive_restaurant_menu();

NOTIFY pgrst, 'reload schema';

COMMIT;
