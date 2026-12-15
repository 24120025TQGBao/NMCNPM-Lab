-- BE13 on the audited hosted schema. Keep han_che_an_uong as the canonical table.
-- Existing restriction rows are never rewritten during this migration.
BEGIN;
CREATE TABLE IF NOT EXISTS public.ho_so_an_uong (
  ma_nd uuid PRIMARY KEY REFERENCES public.nguoi_dung(ma_nd) ON DELETE CASCADE,
  ghi_chu_an_uong text,
  tao_luc timestamptz NOT NULL DEFAULT now(),
  sua_luc timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ho_so_an_uong_note_check CHECK (ghi_chu_an_uong IS NULL OR (ghi_chu_an_uong ~ '[^[:space:]]' AND length(ghi_chu_an_uong) <= 2000))
);
INSERT INTO public.ho_so_an_uong(ma_nd)
SELECT ma_nd FROM public.nguoi_dung ON CONFLICT (ma_nd) DO NOTHING;
CREATE OR REPLACE FUNCTION app_private.initialize_eating_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO public.ho_so_an_uong(ma_nd) VALUES (NEW.ma_nd) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER initialize_eating_profile AFTER INSERT ON public.nguoi_dung
FOR EACH ROW EXECUTE FUNCTION app_private.initialize_eating_profile();
ALTER TABLE public.ho_so_an_uong ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_eating_profile_read ON public.ho_so_an_uong FOR SELECT TO authenticated
USING (ma_nd=auth.uid() AND app_private.active_user());
CREATE POLICY own_eating_profile_update ON public.ho_so_an_uong FOR UPDATE TO authenticated
USING (ma_nd=auth.uid() AND app_private.active_user())
WITH CHECK (ma_nd=auth.uid() AND app_private.active_user());
REVOKE ALL ON public.ho_so_an_uong FROM PUBLIC,anon;
GRANT SELECT,UPDATE ON public.ho_so_an_uong TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ho_so_an_uong TO service_role;

CREATE OR REPLACE FUNCTION app_private.lock_own_eating_profile() RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE caller uuid:=auth.uid();
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.nguoi_dung WHERE ma_nd=caller AND trang_thai='ACTIVE' FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.ho_so_an_uong WHERE ma_nd=caller FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Eating profile is missing' USING ERRCODE='P0002'; END IF;
  RETURN caller;
END $$;
CREATE OR REPLACE FUNCTION public.update_own_profile(p_display_name text,p_avatar_url text,p_dietary_notes text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE caller uuid:=app_private.lock_own_eating_profile();
BEGIN
  IF p_display_name IS NULL OR p_display_name !~ '[^[:space:]]'
    OR (p_avatar_url IS NOT NULL AND p_avatar_url !~* '^https?://[^[:space:]/?#]+[^[:space:]]*$')
    OR (p_dietary_notes IS NOT NULL AND (p_dietary_notes !~ '[^[:space:]]' OR length(p_dietary_notes)>2000))
  THEN RAISE EXCEPTION 'Invalid profile details' USING ERRCODE='22023'; END IF;
  UPDATE public.nguoi_dung SET ten_hien_thi=p_display_name,anh_dai_dien=p_avatar_url WHERE ma_nd=caller;
  UPDATE public.ho_so_an_uong SET ghi_chu_an_uong=p_dietary_notes,sua_luc=now() WHERE ma_nd=caller;
END $$;
CREATE OR REPLACE FUNCTION public.replace_own_allergies(p_group_ids bigint[],p_ingredient_restrictions jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE caller uuid:=app_private.lock_own_eating_profile();
BEGIN
  IF p_group_ids IS NULL OR array_position(p_group_ids,NULL) IS NOT NULL
    OR jsonb_typeof(p_ingredient_restrictions) IS DISTINCT FROM 'array'
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_ingredient_restrictions) r
      WHERE jsonb_typeof(r) <> 'object' OR r->>'type' NOT IN ('ALLERGY','AVOID')
        OR (r->>'ingredient_id') IS NULL)
  THEN RAISE EXCEPTION 'Invalid restriction lists' USING ERRCODE='22023'; END IF;
  DELETE FROM public.han_che_an_uong WHERE ma_nd=caller;
  INSERT INTO public.han_che_an_uong(ma_nd,loai_han_che,ma_nhom)
    SELECT caller,'ALLERGY',id FROM unnest(p_group_ids) id;
  INSERT INTO public.han_che_an_uong(ma_nd,loai_han_che,ma_nl)
    SELECT caller,r.type,r.ingredient_id
    FROM jsonb_to_recordset(p_ingredient_restrictions) r(ingredient_id bigint,type text);
END $$;
CREATE OR REPLACE FUNCTION public.get_own_allergies() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
SELECT jsonb_build_object(
  'allergy_group_ids',coalesce((SELECT jsonb_agg(h.ma_nhom ORDER BY h.ma_nhom)
    FROM public.han_che_an_uong h WHERE h.ma_nd=p.ma_nd AND h.ma_nhom IS NOT NULL),'[]'::jsonb),
  'ingredient_restrictions',coalesce((SELECT jsonb_agg(jsonb_build_object('ingredient_id',h.ma_nl,'type',h.loai_han_che) ORDER BY h.ma_nl)
    FROM public.han_che_an_uong h WHERE h.ma_nd=p.ma_nd AND h.ma_nl IS NOT NULL),'[]'::jsonb))
FROM public.ho_so_an_uong p WHERE p.ma_nd=auth.uid() AND app_private.active_user()
$$;
REVOKE ALL ON FUNCTION app_private.lock_own_eating_profile(),public.update_own_profile(text,text,text),
  public.replace_own_allergies(bigint[],jsonb),public.get_own_allergies() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION app_private.lock_own_eating_profile(),public.update_own_profile(text,text,text),
  public.replace_own_allergies(bigint[],jsonb),public.get_own_allergies() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
