-- BE13. Apply after DB15 profiles/allergies and DB16 security.
BEGIN;

CREATE FUNCTION app_private.lock_own_eating_profile() RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  caller uuid := auth.uid();
  account_state text;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;

  SELECT trang_thai INTO account_state FROM public.nguoi_dung WHERE ma_nd=caller;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account profile is missing' USING ERRCODE='P0002';
  END IF;
  IF account_state IS DISTINCT FROM 'ACTIVE' THEN
    RAISE EXCEPTION 'Active account required' USING ERRCODE='42501';
  END IF;

  -- Serialize both writers and account moderation. Recheck status after waiting.
  PERFORM 1 FROM public.nguoi_dung WHERE ma_nd=caller AND trang_thai='ACTIVE'
    FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active account required' USING ERRCODE='42501';
  END IF;

  PERFORM 1 FROM public.ho_so_an_uong WHERE ma_nd=caller FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Eating profile is missing' USING ERRCODE='P0002';
  END IF;
  RETURN caller;
END $$;

CREATE FUNCTION public.update_own_profile(
  p_display_name text, p_avatar_url text, p_dietary_notes text
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE caller uuid := app_private.lock_own_eating_profile();
BEGIN
  IF p_display_name IS NULL OR p_display_name !~ '[^[:space:]]'
      OR (p_avatar_url IS NOT NULL AND p_avatar_url !~* '^https?://[^[:space:]/?#]+[^[:space:]]*$')
      OR (p_dietary_notes IS NOT NULL AND
          (p_dietary_notes !~ '[^[:space:]]' OR length(p_dietary_notes) > 2000)) THEN
    RAISE EXCEPTION 'Invalid profile details' USING ERRCODE='22023';
  END IF;

  UPDATE public.nguoi_dung SET ten_hien_thi=p_display_name, anh_dai_dien=p_avatar_url
    WHERE ma_nd=caller;
  UPDATE public.ho_so_an_uong SET ghi_chu_an_uong=p_dietary_notes WHERE ma_nd=caller;
END $$;

CREATE FUNCTION public.replace_own_allergies(
  p_group_ids bigint[], p_ingredient_restrictions jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE caller uuid := app_private.lock_own_eating_profile();
BEGIN
  IF p_group_ids IS NULL OR jsonb_typeof(p_ingredient_restrictions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Both restriction lists are required' USING ERRCODE='22023';
  END IF;

  DELETE FROM public.di_ung_ho_so WHERE ma_nd=caller;
  INSERT INTO public.di_ung_ho_so (ma_nd, ma_nhom)
    SELECT caller, id FROM unnest(p_group_ids) AS groups(id);

  DELETE FROM public.han_che_nguyen_lieu WHERE ma_nd=caller;
  INSERT INTO public.han_che_nguyen_lieu (ma_nd, ma_nl, loai_han_che)
    SELECT caller, ingredient_id, type
    FROM jsonb_to_recordset(p_ingredient_restrictions) AS restrictions(ingredient_id bigint, type text);
END $$;

-- Read both lists from one snapshot. Aggregation avoids HTTP row limits.
CREATE FUNCTION public.get_own_allergies() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT jsonb_build_object(
    'allergy_group_ids', coalesce((
      SELECT jsonb_agg(g.ma_nhom ORDER BY g.ma_nhom)
      FROM public.di_ung_ho_so g WHERE g.ma_nd=p.ma_nd
    ), '[]'::jsonb),
    'ingredient_restrictions', coalesce((
      SELECT jsonb_agg(jsonb_build_object('ingredient_id', h.ma_nl, 'type', h.loai_han_che)
        ORDER BY h.ma_nl)
      FROM public.han_che_nguyen_lieu h WHERE h.ma_nd=p.ma_nd
    ), '[]'::jsonb)
  )
  FROM public.ho_so_an_uong p WHERE p.ma_nd=auth.uid();
$$;

REVOKE ALL ON FUNCTION app_private.lock_own_eating_profile(),
  public.update_own_profile(text,text,text), public.replace_own_allergies(bigint[],jsonb),
  public.get_own_allergies()
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION app_private.lock_own_eating_profile(),
  public.update_own_profile(text,text,text), public.replace_own_allergies(bigint[],jsonb),
  public.get_own_allergies()
  TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
