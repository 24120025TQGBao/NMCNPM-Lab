-- After DB15 migrations 003-005 (or db15_remaining.sql), never before them.
BEGIN;
-- Explicit manifest: fail atomically when a DB15 dependency is missing.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.nguoi_dung','public.mon_an','public.thuoc_tinh_mon','public.nguyen_lieu',
    'public.mon_an_thuoc_tinh','public.tag','public.mon_an_tag','public.so_thich_nguoi_dung','public.han_che_nguyen_lieu',
    'public.mon_yeu_thich','public.cong_thuc','public.ct_nguyen_lieu','public.buoc_cong_thuc',
    'public.quan_an','public.thuc_don','public.bai_dang','public.binh_luan','public.cam_xuc',
    'public.tep_dinh_kem','public.bao_cao','public.nhat_ky_kiem_duyet',
    'public.nguyen_lieu_dong_nghia','public.ho_so_an_uong','public.nhom_di_ung',
    'public.nguyen_lieu_nhom_di_ung','public.di_ung_ho_so','public.ban_nhap_cong_thuc',
    'public.luot_chia_se','app_private.du_lieu_tho','app_private.ingredient_merge_audit'
  ] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY',t);
  END LOOP;
END $$;
-- Merge audit has no client policy: only database maintenance may access it.
REVOKE ALL ON app_private.ingredient_merge_audit FROM PUBLIC,anon,authenticated;

-- Row ownership alone does not protect provenance columns. This trigger also
-- runs inside SECURITY DEFINER RPCs; use JWT identity rather than current_user.
CREATE FUNCTION app_private.guard_v2_provenance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    IF coalesce(auth.role(),'') IN ('anon','authenticated') THEN
      RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
    END IF;
    RETURN NEW; -- trusted SQL/service writes without an end-user identity
  END IF;
  IF app_private.is_admin() THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.nguon IS NOT NULL OR NEW.url_nguon IS NOT NULL OR NEW.giay_phep IS NOT NULL
      OR NEW.ngay_thu_thap IS NOT NULL OR NEW.trang_thai_du_lieu<>'CHUA_RA_SOAT' THEN
      RAISE EXCEPTION 'Provenance requires an active curator' USING ERRCODE='42501';
    END IF;
  ELSIF (NEW.nguon,NEW.url_nguon,NEW.giay_phep,NEW.ngay_thu_thap,NEW.trang_thai_du_lieu)
    IS DISTINCT FROM (OLD.nguon,OLD.url_nguon,OLD.giay_phep,OLD.ngay_thu_thap,OLD.trang_thai_du_lieu) THEN
    RAISE EXCEPTION 'Provenance requires an active curator' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_v2_provenance BEFORE INSERT OR UPDATE ON public.mon_an
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_v2_provenance();
CREATE TRIGGER guard_v2_provenance BEFORE INSERT OR UPDATE ON public.cong_thuc
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_v2_provenance();
REVOKE ALL ON FUNCTION app_private.guard_v2_provenance() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
