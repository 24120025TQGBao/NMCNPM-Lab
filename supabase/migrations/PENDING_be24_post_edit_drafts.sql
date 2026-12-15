-- BE24 phần A (chờ Bảo đặt số thứ tự). RPC update_post_with_recipe thay toàn bộ
-- công thức và cập nhật bài trong một giao dịch. Chỉ GRANT EXECUTE cho authenticated.
-- Dùng lại resolve_ingredient và get_public_post của các migration Sprint 3.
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
  IF NOT FOUND OR recipe.ma_nguoi_tao IS DISTINCT FROM actor THEN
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

  -- ma_ct không có ràng buộc UNIQUE trên bai_dang. Không sửa nội dung của bài khác.
  IF EXISTS (SELECT 1 FROM public.bai_dang WHERE ma_ct = recipe.ma_ct AND ma_bai <> p_post_id) THEN
    INSERT INTO public.cong_thuc(ma_mon, ma_nguoi_tao, ten_ct, thoi_gian_phut, servings)
    VALUES (recipe.ma_mon, actor, btrim(p_title), recipe.thoi_gian_phut, recipe.servings)
    RETURNING ma_ct INTO recipe.ma_ct;
  ELSE
    UPDATE public.cong_thuc SET ten_ct = btrim(p_title) WHERE ma_ct = recipe.ma_ct;
    DELETE FROM public.ct_nguyen_lieu WHERE ma_ct = recipe.ma_ct;
    DELETE FROM public.buoc_cong_thuc WHERE ma_ct = recipe.ma_ct;
  END IF;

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
  SET ma_ct = recipe.ma_ct, tieu_de = btrim(p_title),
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

NOTIFY pgrst, 'reload schema';
COMMIT;
