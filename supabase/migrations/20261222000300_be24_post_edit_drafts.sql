-- BE24 (nhánh linh/be24-post-edit-drafts, PR #64). Số 20261222000300 là số đề xuất, chờ Bảo
-- duyệt trong PR.
-- Phần A: update_post_with_recipe (bài RECIPE) và update_review_post (bài REVIEW) kiểm tra và ghi
-- trong một giao dịch. Chỉ GRANT EXECUTE cho authenticated.
-- Dùng lại resolve_ingredient, get_public_post (Sprint 3) và get_public_review (BE23, 20261222000200).
BEGIN;

CREATE OR REPLACE FUNCTION public.update_post_with_recipe(
  p_post_id bigint, p_dish_id bigint, p_title text, p_content text,
  p_ingredients jsonb, p_steps jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  post public.bai_dang%ROWTYPE;
  recipe public.cong_thuc%ROWTYPE;
  item jsonb;
  ingredient_id bigint;
  ingredient_name text;
  edited_at timestamptz;
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;

  -- Kiểm tra quyền sau khi khóa để phát hiện bài bị ẩn hoặc xóa trong lúc sửa.
  SELECT * INTO post FROM public.bai_dang WHERE ma_bai = p_post_id FOR UPDATE;
  IF NOT FOUND OR post.trang_thai IN ('DRAFT', 'DELETED')
     OR (post.trang_thai = 'HIDDEN' AND post.ma_tac_gia <> actor) THEN
    RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
  END IF;
  IF post.ma_tac_gia <> actor THEN RAISE EXCEPTION 'ERR_NOT_OWNER'; END IF;
  IF post.trang_thai <> 'PUBLIC' THEN RAISE EXCEPTION 'ERR_NOT_EDITABLE'; END IF;
  IF post.loai_bai <> 'RECIPE' THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

  SELECT * INTO recipe FROM public.cong_thuc WHERE ma_ct = post.ma_ct FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_POST_NOT_FOUND'; END IF;
  -- Kiểm tra dưới khóa, kể cả khi bài khác bị RLS ẩn với tác giả.
  IF EXISTS (SELECT 1 FROM public.bai_dang WHERE ma_ct = post.ma_ct AND ma_bai <> p_post_id) THEN
    RAISE EXCEPTION 'ERR_RECIPE_SHARED';
  END IF;
  IF recipe.ma_nguoi_tao IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'ERR_NOT_OWNER';
  END IF;
  IF recipe.ma_mon IS DISTINCT FROM p_dish_id THEN RAISE EXCEPTION 'ERR_DISH_CHANGED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.mon_an WHERE ma_mon = p_dish_id AND trang_thai = 'ACTIVE') THEN
    RAISE EXCEPTION 'ERR_DISH_NOT_FOUND';
  END IF;

  IF p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 150
     OR (p_content IS NOT NULL AND length(btrim(p_content)) NOT BETWEEN 1 AND 2000)
     OR jsonb_typeof(p_ingredients) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_steps) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'ERR_VALIDATION';
  END IF;
  IF jsonb_array_length(p_ingredients) NOT BETWEEN 1 AND 50
     OR jsonb_array_length(p_steps) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'ERR_VALIDATION';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_ingredients) AS i WHERE i->>'role' = 'PRIMARY'
  ) THEN RAISE EXCEPTION 'ERR_PRIMARY_INGREDIENT_REQUIRED'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_steps) AS s
    WHERE jsonb_typeof(s->'content') IS DISTINCT FROM 'string'
       OR length(btrim(s->>'content')) NOT BETWEEN 1 AND 1000
  ) THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

  UPDATE public.cong_thuc SET ten_ct = btrim(p_title) WHERE ma_ct = recipe.ma_ct;
  DELETE FROM public.ct_nguyen_lieu WHERE ma_ct = recipe.ma_ct;
  DELETE FROM public.buoc_cong_thuc WHERE ma_ct = recipe.ma_ct;

  FOR item IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
    IF item ? 'role' AND coalesce(item->>'role', '') NOT IN ('PRIMARY', 'SECONDARY') THEN
      RAISE EXCEPTION 'ERR_INGREDIENT_ROLE_INVALID';
    END IF;
    IF (item->>'quantity' IS NOT NULL AND (jsonb_typeof(item->'quantity') <> 'number'
        OR (item->>'quantity')::numeric <= 0))
       OR (item->>'unit' IS NOT NULL AND (jsonb_typeof(item->'unit') <> 'string'
        OR length(btrim(item->>'unit')) NOT BETWEEN 1 AND 30)) THEN
      RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;
    IF item->>'ingredient_id' IS NOT NULL THEN
      IF jsonb_typeof(item->'ingredient_id') <> 'number' OR item->>'ingredient_id' !~ '^[1-9][0-9]*$' THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
      END IF;
      SELECT ma_nl INTO ingredient_id FROM public.nguyen_lieu
        WHERE ma_nl = (item->>'ingredient_id')::bigint;
      IF NOT FOUND THEN RAISE EXCEPTION 'ERR_INGREDIENT_NOT_FOUND'; END IF;
    ELSE
      ingredient_name := btrim(item->>'name');
      IF jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
         OR length(ingredient_name) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'ERR_VALIDATION';
      END IF;
      ingredient_id := public.resolve_ingredient(ingredient_name);
      IF ingredient_id IS NULL THEN
        BEGIN
          INSERT INTO public.nguyen_lieu(ten_nl) VALUES (ingredient_name)
            RETURNING ma_nl INTO ingredient_id;
        EXCEPTION WHEN unique_violation THEN
          -- Một giao dịch khác vừa thêm cùng tên hoặc từ đồng nghĩa.
          ingredient_id := public.resolve_ingredient(ingredient_name);
          IF ingredient_id IS NULL THEN RAISE; END IF;
        END;
      END IF;
    END IF;

    BEGIN
      INSERT INTO public.ct_nguyen_lieu(ma_ct, ma_nl, so_luong, don_vi, vai_tro_nl)
      VALUES (recipe.ma_ct, ingredient_id, (item->>'quantity')::numeric,
              btrim(item->>'unit'), coalesce(item->>'role', 'SECONDARY'));
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'ERR_INGREDIENT_DUPLICATE';
    END;
  END LOOP;

  INSERT INTO public.buoc_cong_thuc(ma_ct, stt, noi_dung)
  SELECT recipe.ma_ct, s.ord::int, btrim(s.val->>'content')
  FROM jsonb_array_elements(p_steps) WITH ORDINALITY AS s(val, ord);

  UPDATE public.bai_dang
  SET tieu_de = btrim(p_title),
      noi_dung = coalesce(btrim(p_content), btrim(p_title)), sua_luc = now()
  WHERE ma_bai = p_post_id
  RETURNING sua_luc INTO edited_at;

  -- stamp_edit có thể ghi lại mốc thời gian. Dùng giá trị đã lưu và giữ số tương tác.
  result := public.get_public_post(p_post_id);
  IF result IS NULL THEN RAISE EXCEPTION 'ERR_POST_NOT_FOUND'; END IF;
  RETURN result || jsonb_build_object('type', 'RECIPE', 'edited_at', edited_at);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RAISE EXCEPTION 'ERR_VALIDATION';
END;
$$;

REVOKE ALL ON FUNCTION public.update_post_with_recipe(bigint,bigint,text,text,jsonb,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_post_with_recipe(bigint,bigint,text,text,jsonb,jsonb)
  TO authenticated;

-- Thay toàn bộ bài REVIEW. Trả về đúng cấu trúc của get_public_review (GET /api/posts/:id).
CREATE OR REPLACE FUNCTION public.update_review_post(
  p_post_id bigint, p_restaurant_id bigint, p_rating integer, p_title text, p_content text,
  p_dish_id bigint DEFAULT NULL, p_price_paid numeric DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  post public.bai_dang%ROWTYPE;
  edited_at timestamptz;
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;

  -- Kiểm tra quyền sau khi khóa để phát hiện bài bị ẩn hoặc xóa trong lúc sửa.
  SELECT * INTO post FROM public.bai_dang WHERE ma_bai = p_post_id FOR UPDATE;
  IF NOT FOUND OR post.trang_thai IN ('DRAFT', 'DELETED')
     OR (post.trang_thai = 'HIDDEN' AND post.ma_tac_gia <> actor) THEN
    RAISE EXCEPTION 'ERR_POST_NOT_FOUND';
  END IF;
  IF post.ma_tac_gia <> actor THEN RAISE EXCEPTION 'ERR_NOT_OWNER'; END IF;
  IF post.trang_thai <> 'PUBLIC' THEN RAISE EXCEPTION 'ERR_NOT_EDITABLE'; END IF;
  IF post.loai_bai <> 'REVIEW' THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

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
  -- Cùng giới hạn với API, cho trường hợp gọi thẳng RPC. NaN lớn hơn mọi số nên cũng bị chặn.
  IF p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 150
     OR p_content IS NULL OR length(btrim(p_content)) NOT BETWEEN 1 AND 2000
     OR p_price_paid < 0 OR p_price_paid >= 1e10 THEN
    RAISE EXCEPTION 'ERR_VALIDATION';
  END IF;

  UPDATE public.bai_dang
  SET tieu_de = btrim(p_title), noi_dung = btrim(p_content), diem_danh_gia = p_rating,
      ma_quan = p_restaurant_id, ma_mon_da_dung = p_dish_id, gia_da_tra = p_price_paid,
      sua_luc = now()
  WHERE ma_bai = p_post_id
  RETURNING sua_luc INTO edited_at;

  -- stamp_edit có thể ghi lại mốc thời gian nên dùng giá trị đã lưu. Không đọc lại được bài
  -- (ví dụ quán vừa ngừng hoạt động) thì ném lỗi để hoàn tác cả UPDATE.
  result := public.get_public_review(p_post_id);
  IF result IS NULL THEN RAISE EXCEPTION 'ERR_POST_NOT_FOUND'; END IF;
  RETURN result || jsonb_build_object('edited_at', edited_at);
END;
$$;

REVOKE ALL ON FUNCTION public.update_review_post(bigint,bigint,integer,text,text,bigint,numeric)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_review_post(bigint,bigint,integer,text,text,bigint,numeric)
  TO authenticated;

-- BE24 phần B: bản nháp bài RECIPE (contract 10.9). Cần migration DB18
-- 202612200001_draft_post_constraints (nới tieu_de, noi_dung và bai_dang_target cho
-- DRAFT, và cho DELETED khi chưa có ma_ct).
-- Nháp là một dòng bai_dang (RECIPE, DRAFT, không tiêu đề, không ma_ct) cộng một dòng
-- ban_nhap_cong_thuc giữ du_lieu. Mọi hàm chỉ thao tác trên nháp của người gọi; nháp của
-- người khác, bài đã đăng, bài đã xóa và bài REVIEW đều báo ERR_DRAFT_NOT_FOUND.

-- Đọc một nháp của mình. Trả NULL khi không có.
CREATE OR REPLACE FUNCTION public.get_recipe_draft(p_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  RETURN (
    SELECT jsonb_build_object('id', b.ma_bai, 'type', b.loai_bai, 'data', d.du_lieu, 'updated_at', d.sua_luc)
    FROM public.bai_dang b
    JOIN public.ban_nhap_cong_thuc d ON d.ma_bai = b.ma_bai
    WHERE b.ma_bai = p_id AND b.ma_tac_gia = actor AND b.loai_bai = 'RECIPE' AND b.trang_thai = 'DRAFT'
  );
END;
$$;

-- Danh sách nháp của mình, sửa gần nhất trước.
CREATE OR REPLACE FUNCTION public.list_recipe_drafts(p_page int, p_limit int) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  page_size int := least(greatest(coalesce(p_limit, 20), 1), 50);
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  RETURN jsonb_build_object(
    -- total đếm đúng tập mà data lật trang được (cùng JOIN và điều kiện).
    'total', (SELECT count(*) FROM public.bai_dang b
              JOIN public.ban_nhap_cong_thuc d ON d.ma_bai = b.ma_bai
              WHERE b.ma_tac_gia = actor AND b.loai_bai = 'RECIPE' AND b.trang_thai = 'DRAFT'),
    'data', coalesce((
      SELECT jsonb_agg(p.item ORDER BY p.sua_luc DESC, p.ma_bai DESC)
      FROM (
        SELECT b.ma_bai, d.sua_luc, jsonb_build_object(
          'id', b.ma_bai, 'type', b.loai_bai, 'data', d.du_lieu, 'updated_at', d.sua_luc) AS item
        FROM public.bai_dang b
        JOIN public.ban_nhap_cong_thuc d ON d.ma_bai = b.ma_bai
        WHERE b.ma_tac_gia = actor AND b.loai_bai = 'RECIPE' AND b.trang_thai = 'DRAFT'
        ORDER BY d.sua_luc DESC, b.ma_bai DESC
        LIMIT page_size
        OFFSET (greatest(coalesce(p_page, 1), 1)::bigint - 1) * page_size
      ) p
    ), '[]'::jsonb)
  );
END;
$$;

-- Tạo nháp. p_data được phép thiếu trường; không ghi tiêu đề hay nội dung giả vào bai_dang.
CREATE OR REPLACE FUNCTION public.create_recipe_draft(p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  draft_id bigint;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

  INSERT INTO public.bai_dang(ma_tac_gia, loai_bai, trang_thai)
  VALUES (actor, 'RECIPE', 'DRAFT') RETURNING ma_bai INTO draft_id;
  INSERT INTO public.ban_nhap_cong_thuc(ma_bai, du_lieu) VALUES (draft_id, p_data);
  RETURN public.get_recipe_draft(draft_id);
END;
$$;

-- Thay toàn bộ du_lieu của nháp.
CREATE OR REPLACE FUNCTION public.update_recipe_draft(p_id bigint, p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

  -- Khóa để không ghi đè nháp vừa bị xóa hoặc đăng ở tab khác.
  PERFORM 1 FROM public.bai_dang
  WHERE ma_bai = p_id AND ma_tac_gia = actor AND loai_bai = 'RECIPE' AND trang_thai = 'DRAFT' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_DRAFT_NOT_FOUND'; END IF;

  INSERT INTO public.ban_nhap_cong_thuc(ma_bai, du_lieu) VALUES (p_id, p_data)
  ON CONFLICT (ma_bai) DO UPDATE SET du_lieu = EXCLUDED.du_lieu;
  RETURN public.get_recipe_draft(p_id);
END;
$$;

-- Xóa mềm nháp (trigger guard_write và RLS cấm xóa cứng bai_dang). Giữ lại dòng ban_nhap_cong_thuc.
CREATE OR REPLACE FUNCTION public.delete_recipe_draft(p_id bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;

  PERFORM 1 FROM public.bai_dang
  WHERE ma_bai = p_id AND ma_tac_gia = actor AND loai_bai = 'RECIPE' AND trang_thai = 'DRAFT' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_DRAFT_NOT_FOUND'; END IF;

  UPDATE public.bai_dang SET trang_thai = 'DELETED' WHERE ma_bai = p_id;
END;
$$;

-- Đăng nháp: kiểm tra du_lieu đã khóa theo các quy tắc của POST /api/posts, tạo bài qua
-- create_post_with_recipe rồi xóa mềm nháp, tất cả trong một giao dịch. Thiếu hoặc sai
-- trường thì ERR_VALIDATION và nháp giữ nguyên. Bài đăng là dòng mới (tao_luc là lúc đăng,
-- vì guard_write cấm đổi tao_luc của dòng nháp); id bài khác id nháp.
CREATE OR REPLACE FUNCTION public.publish_recipe_draft(p_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  draft jsonb;
  item jsonb;
  step jsonb;
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'ERR_UNAUTHORIZED'; END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;

  PERFORM 1 FROM public.bai_dang
  WHERE ma_bai = p_id AND ma_tac_gia = actor AND loai_bai = 'RECIPE' AND trang_thai = 'DRAFT' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_DRAFT_NOT_FOUND'; END IF;
  SELECT du_lieu INTO draft FROM public.ban_nhap_cong_thuc WHERE ma_bai = p_id;
  IF jsonb_typeof(draft) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;

  IF jsonb_typeof(draft->'dish_id') IS DISTINCT FROM 'number'
     OR draft->>'dish_id' !~ '^[1-9][0-9]{0,14}$'
     OR jsonb_typeof(draft->'title') IS DISTINCT FROM 'string'
     OR length(btrim(draft->>'title')) NOT BETWEEN 3 AND 150
     OR (draft->>'content' IS NOT NULL AND (jsonb_typeof(draft->'content') <> 'string'
         OR length(btrim(draft->>'content')) NOT BETWEEN 1 AND 2000))
     OR jsonb_typeof(draft->'ingredients') IS DISTINCT FROM 'array'
     OR jsonb_typeof(draft->'steps') IS DISTINCT FROM 'array'
     OR jsonb_array_length(draft->'ingredients') NOT BETWEEN 1 AND 50
     OR jsonb_array_length(draft->'steps') NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'ERR_VALIDATION';
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(draft->'ingredients') LOOP
    IF jsonb_typeof(item) <> 'object'
       OR (item->>'ingredient_id' IS NULL AND item->>'name' IS NULL)
       OR (item->>'ingredient_id' IS NOT NULL AND (jsonb_typeof(item->'ingredient_id') <> 'number'
           OR item->>'ingredient_id' !~ '^[1-9][0-9]{0,14}$'))
       OR (item->>'name' IS NOT NULL AND (jsonb_typeof(item->'name') <> 'string'
           OR length(btrim(item->>'name')) NOT BETWEEN 1 AND 100))
       OR (item->>'quantity' IS NOT NULL AND (jsonb_typeof(item->'quantity') <> 'number'
           OR (item->>'quantity')::numeric <= 0))
       OR (item->>'unit' IS NOT NULL AND (jsonb_typeof(item->'unit') <> 'string'
           OR length(btrim(item->>'unit')) NOT BETWEEN 1 AND 30)) THEN
      RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;
  END LOOP;
  FOR step IN SELECT value FROM jsonb_array_elements(draft->'steps') LOOP
    IF jsonb_typeof(step) <> 'object' OR jsonb_typeof(step->'content') IS DISTINCT FROM 'string'
       OR length(btrim(step->>'content')) NOT BETWEEN 1 AND 1000 THEN
      RAISE EXCEPTION 'ERR_VALIDATION';
    END IF;
  END LOOP;

  -- Kiểm tra món ACTIVE, vai trò nguyên liệu, PRIMARY và trùng nguyên liệu nằm trong RPC này.
  result := public.create_post_with_recipe(
    (draft->>'dish_id')::bigint, btrim(draft->>'title'), draft->>'content',
    draft->'ingredients', draft->'steps');

  UPDATE public.bai_dang SET trang_thai = 'DELETED' WHERE ma_bai = p_id;
  RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RAISE EXCEPTION 'ERR_VALIDATION';
END;
$$;

REVOKE ALL ON FUNCTION public.get_recipe_draft(bigint),
  public.list_recipe_drafts(int, int), public.create_recipe_draft(jsonb),
  public.update_recipe_draft(bigint, jsonb), public.delete_recipe_draft(bigint),
  public.publish_recipe_draft(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_recipe_draft(bigint),
  public.list_recipe_drafts(int, int), public.create_recipe_draft(jsonb),
  public.update_recipe_draft(bigint, jsonb), public.delete_recipe_draft(bigint),
  public.publish_recipe_draft(bigint)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
