-- DB15: threaded comments, recipe drafts, reactions, shares and retained audit.
BEGIN;

-- Replace only the known legacy CHECK; keep PUBLIC/REVIEW link integrity.
ALTER TABLE public.bai_dang DROP CONSTRAINT IF EXISTS bai_dang_type_target;
-- bai_dang_target, installed by BE07, allows missing links only for DRAFT.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.bai_dang'::regclass AND conname='bai_dang_target') THEN
    RAISE EXCEPTION 'BE07 bai_dang_target is required; audit the target schema first';
  END IF;
END $$;

ALTER TABLE public.binh_luan ADD COLUMN parent_id bigint REFERENCES public.binh_luan(ma_bl),
  ADD CONSTRAINT db15_comment_not_self CHECK (parent_id IS DISTINCT FROM ma_bl);
CREATE INDEX comment_thread ON public.binh_luan(ma_bai,parent_id,tao_luc,ma_bl);

CREATE FUNCTION app_private.guard_comment_parent() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE parent_post bigint; parent_state text;
BEGIN
  -- Immutable edges plus an already-existing parent prevent cycles, even concurrently.
  IF TG_OP='UPDATE' THEN
    IF (NEW.parent_id,NEW.ma_bai,NEW.ma_bl) IS DISTINCT FROM (OLD.parent_id,OLD.ma_bai,OLD.ma_bl) THEN
      RAISE EXCEPTION 'Comment identity, post and parent are immutable' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.parent_id IS NOT NULL THEN
    SELECT ma_bai,trang_thai INTO parent_post,parent_state FROM public.binh_luan
      WHERE ma_bl=NEW.parent_id FOR SHARE;
    IF parent_post IS DISTINCT FROM NEW.ma_bai OR parent_state IS DISTINCT FROM 'PUBLIC' THEN
      RAISE EXCEPTION 'Reply parent must be PUBLIC and belong to the same post' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_comment_parent BEFORE INSERT OR UPDATE ON public.binh_luan
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_comment_parent();
REVOKE ALL ON FUNCTION app_private.guard_comment_parent() FROM PUBLIC,anon,authenticated;

-- Broaden the existing primary key to the exact uniqueness required by DB15.
-- External FKs depending on the old pair make this transaction stop for review.
DO $$ DECLARE pk text; cols text[]; BEGIN
  SELECT conname,ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY k(attnum,ord)
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum ORDER BY k.ord)
  INTO pk,cols FROM pg_constraint c WHERE c.conrelid='public.cam_xuc'::regclass AND c.contype='p';
  IF cols IS DISTINCT FROM ARRAY['ma_nd','ma_bai'] THEN
    RAISE EXCEPTION 'Unexpected reaction primary key: %; review before changing',cols;
  END IF;
  EXECUTE format('ALTER TABLE public.cam_xuc DROP CONSTRAINT %I',pk);
  ALTER TABLE public.cam_xuc ADD PRIMARY KEY (ma_nd,ma_bai,loai_cam_xuc);
END $$;

CREATE TABLE public.ban_nhap_cong_thuc (
  ma_bai bigint PRIMARY KEY REFERENCES public.bai_dang(ma_bai),
  du_lieu jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(du_lieu)='object'),
  sua_luc timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER stamp_edit BEFORE UPDATE ON public.ban_nhap_cong_thuc
  FOR EACH ROW EXECUTE FUNCTION app_private.stamp_edit();
CREATE TABLE public.luot_chia_se (
  ma_chia_se bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ma_bai bigint NOT NULL REFERENCES public.bai_dang(ma_bai),
  ma_nd uuid NOT NULL REFERENCES public.nguoi_dung(ma_nd),
  tao_luc timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shares_by_post ON public.luot_chia_se(ma_bai,tao_luc);
CREATE INDEX shares_by_user ON public.luot_chia_se(ma_nd,tao_luc);
COMMENT ON TABLE public.luot_chia_se IS 'Authenticated share-button events; repeated shares are distinct events, not proof of external delivery.';
COMMENT ON TABLE public.ban_nhap_cong_thuc IS 'Private unvalidated recipe form payload, separate from published structured recipe data.';

CREATE FUNCTION app_private.guard_community_payload() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.bai_dang; actor uuid:=auth.uid();
BEGIN
  IF TG_OP='UPDATE' AND NEW.ma_bai IS DISTINCT FROM OLD.ma_bai THEN
    RAISE EXCEPTION 'Cannot move payload to another post' USING ERRCODE='23514';
  END IF;
  SELECT * INTO p FROM public.bai_dang WHERE ma_bai=NEW.ma_bai FOR SHARE;
  IF TG_TABLE_NAME='ban_nhap_cong_thuc' THEN
    IF p.loai_bai IS DISTINCT FROM 'RECIPE' OR p.trang_thai IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'Recipe draft payload requires a DRAFT recipe post' USING ERRCODE='23514';
    END IF;
    IF actor IS NOT NULL AND (p.ma_tac_gia<>actor OR NOT app_private.active_user()) THEN
      RAISE EXCEPTION 'Only the active draft author may write' USING ERRCODE='42501';
    END IF;
  ELSE
    IF p.trang_thai IS DISTINCT FROM 'PUBLIC' THEN
      RAISE EXCEPTION 'Only PUBLIC posts may be shared' USING ERRCODE='23514';
    END IF;
    IF actor IS NOT NULL AND (NEW.ma_nd<>actor OR NOT app_private.active_user()) THEN
      RAISE EXCEPTION 'Cannot record another user share' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_community_payload BEFORE INSERT OR UPDATE ON public.ban_nhap_cong_thuc
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_community_payload();
CREATE TRIGGER guard_community_payload BEFORE INSERT ON public.luot_chia_se
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_community_payload();
REVOKE ALL ON FUNCTION app_private.guard_community_payload() FROM PUBLIC,anon,authenticated;

ALTER TABLE public.ban_nhap_cong_thuc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.luot_chia_se ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ban_nhap_cong_thuc TO authenticated;
GRANT SELECT,INSERT ON public.luot_chia_se TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ban_nhap_cong_thuc TO service_role;
GRANT SELECT,INSERT ON public.luot_chia_se TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.luot_chia_se_ma_chia_se_seq TO authenticated,service_role;
CREATE POLICY db15_draft_allow ON public.ban_nhap_cong_thuc AS PERMISSIVE FOR ALL TO authenticated
  USING (app_private.active_user() AND app_private.owns_post(ma_bai))
  WITH CHECK (app_private.active_user() AND app_private.owns_post(ma_bai));
CREATE POLICY db15_draft_limit ON public.ban_nhap_cong_thuc AS RESTRICTIVE FOR ALL TO anon,authenticated
  USING (app_private.active_user() AND app_private.owns_post(ma_bai))
  WITH CHECK (app_private.active_user() AND app_private.owns_post(ma_bai));
CREATE POLICY db15_share_read_allow ON public.luot_chia_se AS PERMISSIVE FOR SELECT TO authenticated
  USING (app_private.active_user() AND (ma_nd=auth.uid() OR app_private.is_admin()));
CREATE POLICY db15_share_read_limit ON public.luot_chia_se AS RESTRICTIVE FOR SELECT TO anon,authenticated
  USING (app_private.active_user() AND (ma_nd=auth.uid() OR app_private.is_admin()));
CREATE POLICY db15_share_write_allow ON public.luot_chia_se AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (app_private.active_user() AND ma_nd=auth.uid() AND app_private.public_post(ma_bai));
CREATE POLICY db15_share_write_limit ON public.luot_chia_se AS RESTRICTIVE FOR INSERT TO anon,authenticated
  WITH CHECK (app_private.active_user() AND ma_nd=auth.uid() AND app_private.public_post(ma_bai));

-- Retain moderation history even for trusted server writes; never truncate it.
CREATE FUNCTION app_private.retain_moderation_history() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'Moderation history is append-only' USING ERRCODE='23514'; END $$;
CREATE TRIGGER retain_moderation_history BEFORE UPDATE OR DELETE ON public.nhat_ky_kiem_duyet
  FOR EACH ROW EXECUTE FUNCTION app_private.retain_moderation_history();
CREATE TRIGGER retain_moderation_history_truncate BEFORE TRUNCATE ON public.nhat_ky_kiem_duyet
  FOR EACH STATEMENT EXECUTE FUNCTION app_private.retain_moderation_history();
REVOKE ALL ON FUNCTION app_private.retain_moderation_history() FROM PUBLIC,anon,authenticated;
CREATE POLICY db15_audit_read_limit ON public.nhat_ky_kiem_duyet AS RESTRICTIVE FOR SELECT TO anon,authenticated
  USING (app_private.is_admin());
NOTIFY pgrst,'reload schema';
COMMIT;
