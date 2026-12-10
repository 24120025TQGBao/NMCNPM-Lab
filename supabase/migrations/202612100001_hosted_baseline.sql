-- Captured from hosted project zccymzcmljwqurdgfvul on 2026-12-10 via read-only pg_catalog queries.

-- Fresh local database bootstrap only. On the hosted project, verify the manifest

-- and mark this version applied after PO approval; do not execute this DDL there.

-- See docs/sprint3-hosted-schema-manifest.json and docs/sprint3-migration-plan.md.

BEGIN;

SET LOCAL search_path = public, app_private, pg_catalog;

CREATE SCHEMA IF NOT EXISTS app_private;

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.normalize_ingredient_name(value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO ''
AS $function$
 SELECT btrim(regexp_replace(translate(lower(normalize(value, NFC)),
 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'), '[[:space:]]+', ' ', 'g'))
$function$;

CREATE TABLE "app_private"."du_lieu_tho" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "nguon" text NOT NULL,
  "url_nguon" text NOT NULL,
  "loai_noi_dung" text NOT NULL,
  "noi_dung_tho" text NOT NULL,
  "ngay_thu_thap" timestamp with time zone DEFAULT now() NOT NULL,
  "trang_thai_xu_ly" text DEFAULT 'CHUA_CHUAN_HOA'::text NOT NULL,
  "giay_phep" text
);

CREATE TABLE "app_private"."ingredient_merge_audit" (
  "old_id" bigint NOT NULL,
  "canonical_id" bigint NOT NULL,
  "original_ingredient" jsonb NOT NULL,
  "recipe_rows" jsonb NOT NULL,
  "restriction_rows" jsonb NOT NULL,
  "merged_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "app_private"."schema_change_archive" (
  "ma_luu_tru" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "dot_thay_doi" text NOT NULL,
  "bang_nguon" text NOT NULL,
  "du_lieu" jsonb NOT NULL,
  "luu_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."bai_dang" (
  "ma_bai" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_tac_gia" uuid NOT NULL,
  "loai_bai" text NOT NULL,
  "ma_ct" bigint,
  "ma_quan" bigint,
  "ma_mon_da_dung" bigint,
  "tieu_de" text NOT NULL,
  "noi_dung" text NOT NULL,
  "gia_da_tra" numeric(12,2),
  "trang_thai" text DEFAULT 'DRAFT'::text NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL,
  "sua_luc" timestamp with time zone
);

CREATE TABLE "public"."ban_nhap_cong_thuc" (
  "ma_bai" bigint NOT NULL,
  "du_lieu" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "sua_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."bao_cao" (
  "ma_bao_cao" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_nguoi_bao_cao" uuid NOT NULL,
  "ma_bai" bigint,
  "ma_bl" bigint,
  "ly_do" text NOT NULL,
  "trang_thai" text DEFAULT 'PENDING'::text NOT NULL,
  "ma_nguoi_xu_ly" uuid,
  "thoi_diem_xu_ly" timestamp with time zone,
  "ly_do_xu_ly" text,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL,
  "an_luc" timestamp with time zone
);

CREATE TABLE "public"."binh_luan" (
  "ma_bl" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_bai" bigint NOT NULL,
  "ma_tac_gia" uuid NOT NULL,
  "noi_dung" text NOT NULL,
  "trang_thai" text DEFAULT 'PUBLIC'::text NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL,
  "sua_luc" timestamp with time zone,
  "parent_id" bigint
);

CREATE TABLE "public"."buoc_cong_thuc" (
  "ma_ct" bigint NOT NULL,
  "stt" integer NOT NULL,
  "noi_dung" text NOT NULL
);

CREATE TABLE "public"."cam_xuc" (
  "ma_nd" uuid NOT NULL,
  "ma_bai" bigint NOT NULL,
  "__baseline_dropped_column" text,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL
);

-- The hosted table has a dropped physical column at attnum 3.
ALTER TABLE "public"."cam_xuc" DROP COLUMN "__baseline_dropped_column";

CREATE TABLE "public"."cong_thuc" (
  "ma_ct" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_mon" bigint NOT NULL,
  "ma_nguoi_tao" uuid,
  "ten_ct" text NOT NULL,
  "thoi_gian_phut" integer,
  "trang_thai_thanh_phan" text DEFAULT 'INCOMPLETE'::text NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL,
  "trang_thai" text DEFAULT 'ACTIVE'::text NOT NULL,
  "nguon" text,
  "url_nguon" text,
  "giay_phep" text,
  "ngay_thu_thap" timestamp with time zone,
  "trang_thai_du_lieu" text DEFAULT 'CHUA_RA_SOAT'::text NOT NULL,
  "servings" integer
);

CREATE TABLE "public"."ct_nguyen_lieu" (
  "ma_ct" bigint NOT NULL,
  "ma_nl" bigint NOT NULL,
  "so_luong" numeric,
  "don_vi" text,
  "vai_tro_nl" text DEFAULT 'SECONDARY'::text NOT NULL,
  "ghi_chu" text
);

CREATE TABLE "public"."han_che_an_uong" (
  "ma_han_che" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_nd" uuid NOT NULL,
  "loai_han_che" text NOT NULL,
  "ma_nl" bigint,
  "ma_nhom" bigint
);

CREATE TABLE "public"."luot_chia_se" (
  "ma_chia_se" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_bai" bigint NOT NULL,
  "ma_nd" uuid NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."mon_an" (
  "ma_mon" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ten_mon" text NOT NULL,
  "mo_ta_ngan" text,
  "hinh_anh" text,
  "trang_thai" text DEFAULT 'ACTIVE'::text NOT NULL,
  "vung_mien" text,
  "nguon" text,
  "url_nguon" text,
  "giay_phep" text,
  "ngay_thu_thap" timestamp with time zone,
  "trang_thai_du_lieu" text DEFAULT 'CHUA_RA_SOAT'::text NOT NULL
);

CREATE TABLE "public"."mon_an_tag" (
  "ma_mon" bigint NOT NULL,
  "ma_tag" bigint NOT NULL
);

CREATE TABLE "public"."mon_an_thuoc_tinh" (
  "ma_mon" bigint NOT NULL,
  "ma_tt" bigint NOT NULL
);

CREATE TABLE "public"."mon_yeu_thich" (
  "ma_nd" uuid NOT NULL,
  "ma_mon" bigint NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."nguoi_dung" (
  "ma_nd" uuid NOT NULL,
  "ten_hien_thi" text DEFAULT 'Người dùng'::text NOT NULL,
  "anh_dai_dien" text,
  "vai_tro" text DEFAULT 'USER'::text NOT NULL,
  "trang_thai" text DEFAULT 'ACTIVE'::text NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."nguyen_lieu" (
  "ma_nl" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ten_nl" text NOT NULL,
  "la_gia_vi_co_ban" boolean DEFAULT false NOT NULL,
  "ten_khong_dau" text GENERATED ALWAYS AS (normalize_ingredient_name(ten_nl)) STORED
);

CREATE TABLE "public"."nguyen_lieu_dong_nghia" (
  "ten_goi" text NOT NULL,
  "ten_khong_dau" text GENERATED ALWAYS AS (normalize_ingredient_name(ten_goi)) STORED NOT NULL,
  "ma_nl" bigint NOT NULL
);

CREATE TABLE "public"."nguyen_lieu_nhom_di_ung" (
  "ma_anh_xa" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_nl" bigint NOT NULL,
  "ma_nhom" bigint,
  "chua_ro" boolean DEFAULT true NOT NULL
);

CREATE TABLE "public"."nhat_ky_kiem_duyet" (
  "ma_su_kien" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "loai_doi_tuong" text NOT NULL,
  "ma_doi_tuong" text NOT NULL,
  "ma_nguoi_thuc_hien" uuid,
  "vai_tro_luc_xu_ly" text,
  "trang_thai_truoc" text,
  "trang_thai_sau" text NOT NULL,
  "ly_do" text,
  "thoi_diem" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE "public"."nhom_di_ung" (
  "ma_nhom" bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL,
  "slug" text NOT NULL,
  "ten_nhom" text NOT NULL
);

CREATE TABLE "public"."quan_an" (
  "ma_quan" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_chu_so_huu" uuid NOT NULL,
  "ten_quan" text NOT NULL,
  "dia_chi" text NOT NULL,
  "vi_do" numeric(10,7) NOT NULL,
  "kinh_do" numeric(10,7) NOT NULL,
  "trang_thai" text DEFAULT 'ACTIVE'::text NOT NULL,
  "tao_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."so_thich_nguoi_dung" (
  "ma_nd" uuid NOT NULL,
  "ma_tt" bigint NOT NULL
);

CREATE TABLE "public"."tag" (
  "ma_tag" bigint GENERATED BY DEFAULT AS IDENTITY NOT NULL,
  "slug" text NOT NULL,
  "ten_tag" text NOT NULL
);

CREATE TABLE "public"."tep_dinh_kem" (
  "ma_tep" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "ma_bai" bigint,
  "ma_bl" bigint,
  "duong_dan_storage" text NOT NULL,
  "loai_tep" text NOT NULL,
  "thu_tu" integer DEFAULT 0 NOT NULL
);

CREATE TABLE "public"."thuc_don" (
  "ma_quan" bigint NOT NULL,
  "ma_mon" bigint NOT NULL,
  "gia_ban" numeric(12,2) NOT NULL,
  "cap_nhat_luc" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "public"."thuoc_tinh_mon" (
  "ma_tt" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "nhom_tt" text NOT NULL,
  "gia_tri" text NOT NULL
);

CREATE VIEW public."thong_tin_cong_thuc" AS
SELECT ma_ct,
    ma_mon,
    ma_nguoi_tao,
    ten_ct,
    thoi_gian_phut,
    trang_thai_thanh_phan,
    tao_luc,
    trang_thai,
    ((trang_thai_thanh_phan = 'COMPLETE'::text) AND (thoi_gian_phut IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM buoc_cong_thuc b
          WHERE (b.ma_ct = c.ma_ct)))) AS du_thong_tin_huong_dan
   FROM cong_thuc c;;

CREATE OR REPLACE FUNCTION app_private.active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.nguoi_dung WHERE ma_nd=auth.uid() AND trang_thai='ACTIVE')
$function$;

CREATE OR REPLACE FUNCTION app_private.audit_state_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE reason text:=nullif(btrim(current_setting('app.moderation_reason',true)),''); id text; role_at_time text;
BEGIN
  IF NEW.trang_thai IS NOT DISTINCT FROM OLD.trang_thai THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='bao_cao' THEN reason:=NEW.ly_do_xu_ly; END IF;
  IF auth.uid() IS NOT NULL AND (NEW.trang_thai='HIDDEN' OR TG_TABLE_NAME='nguoi_dung') THEN
    IF NOT app_private.is_admin() OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'Admin state changes require a moderation reason; use moderate_content or set_account_state' USING ERRCODE='23514';
    END IF;
  END IF;
  id:=CASE TG_TABLE_NAME WHEN 'bai_dang' THEN to_jsonb(NEW)->>'ma_bai' WHEN 'binh_luan' THEN to_jsonb(NEW)->>'ma_bl'
       WHEN 'nguoi_dung' THEN to_jsonb(NEW)->>'ma_nd' ELSE to_jsonb(NEW)->>'ma_bao_cao' END;
  SELECT vai_tro INTO role_at_time FROM public.nguoi_dung WHERE ma_nd=auth.uid();
  INSERT INTO public.nhat_ky_kiem_duyet(loai_doi_tuong,ma_doi_tuong,ma_nguoi_thuc_hien,vai_tro_luc_xu_ly,trang_thai_truoc,trang_thai_sau,ly_do)
    VALUES (TG_TABLE_NAME,id,auth.uid(),role_at_time,OLD.trang_thai,NEW.trang_thai,reason);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_comment_parent()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_community_payload()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_dietary_restriction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); owner_id uuid;
BEGIN
  IF actor IS NULL THEN
    IF coalesce(auth.role(),'') IN ('anon','authenticated') THEN
      RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF NOT app_private.active_user() THEN
    RAISE EXCEPTION 'Account is locked or missing' USING ERRCODE='42501';
  END IF;
  IF TG_OP='DELETE' THEN owner_id:=OLD.ma_nd; ELSE owner_id:=NEW.ma_nd; END IF;
  IF owner_id<>actor OR (TG_OP='UPDATE' AND
    (NEW.ma_nd IS DISTINCT FROM OLD.ma_nd OR NEW.ma_han_che IS DISTINCT FROM OLD.ma_han_che)) THEN
    RAISE EXCEPTION 'Cannot change another account restriction or its identity' USING ERRCODE='42501';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_report_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); reason text:=nullif(btrim(current_setting('app.moderation_reason',true)),'');
BEGIN
  IF TG_OP IN ('DELETE','TRUNCATE') THEN
    RAISE EXCEPTION 'Reports must be retained; use hide_report' USING ERRCODE='23514';
  END IF;
  IF actor IS NULL AND coalesce(auth.role(),'') IN ('anon','authenticated') THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;
  IF actor IS NOT NULL AND NOT app_private.active_user() THEN
    RAISE EXCEPTION 'Account is locked or missing' USING ERRCODE='42501';
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.an_luc IS NOT NULL OR (actor IS NOT NULL AND
      (NEW.ma_nguoi_bao_cao<>actor OR NEW.trang_thai<>'PENDING')) THEN
      RAISE EXCEPTION 'Reports must start visible and pending under your identity' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.an_luc IS DISTINCT FROM OLD.an_luc THEN
    IF NOT app_private.is_admin() THEN
      RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
    END IF;
    IF OLD.an_luc IS NOT NULL OR NEW.an_luc IS NULL OR reason IS NULL OR reason !~ '[^[:space:]]'
      OR (to_jsonb(NEW)-'an_luc') IS DISTINCT FROM (to_jsonb(OLD)-'an_luc') THEN
      RAISE EXCEPTION 'Hide once with a reason; preserve the report and its decision' USING ERRCODE='23514';
    END IF;
    NEW.an_luc:=clock_timestamp();
    INSERT INTO public.nhat_ky_kiem_duyet(loai_doi_tuong,ma_doi_tuong,ma_nguoi_thuc_hien,
      vai_tro_luc_xu_ly,trang_thai_truoc,trang_thai_sau,ly_do)
    VALUES ('bao_cao',OLD.ma_bao_cao::text,actor,'ADMIN',OLD.trang_thai,'HIDDEN',reason);
  ELSIF actor IS NOT NULL THEN
    IF NOT app_private.is_admin() OR OLD.trang_thai<>'PENDING' OR NEW.trang_thai NOT IN ('RESOLVED','DISMISSED')
      OR NEW.ma_nguoi_xu_ly IS DISTINCT FROM actor
      OR (to_jsonb(NEW)-ARRAY['trang_thai','ma_nguoi_xu_ly','thoi_diem_xu_ly','ly_do_xu_ly'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['trang_thai','ma_nguoi_xu_ly','thoi_diem_xu_ly','ly_do_xu_ly']) THEN
      RAISE EXCEPTION 'Only an active admin can resolve a pending report' USING ERRCODE='42501';
    END IF;
    NEW.thoi_diem_xu_ly:=clock_timestamp();
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_v2_provenance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION app_private.guard_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); admin boolean:=app_private.is_admin(); state text; owner_id uuid;
BEGIN
  IF TG_OP='DELETE' AND TG_TABLE_NAME IN ('bai_dang','binh_luan','bao_cao') THEN
    RAISE EXCEPTION 'Content and reports must be retained; use soft deletion' USING ERRCODE='23514';
  END IF;
  -- Direct maintenance and the server service role are trusted. Never accept an actor ID from the client as authentication.
  IF actor IS NULL THEN
    IF coalesce(auth.role(),'') IN ('anon','authenticated') THEN
      RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF NOT app_private.active_user() THEN RAISE EXCEPTION 'Account is locked or missing' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' THEN
    -- No reparenting, creator changes, or changing immutable identity/timestamps.
    IF EXISTS (SELECT 1 FROM jsonb_each(to_jsonb(OLD)) v WHERE v.key IN
      ('ma_nd','ma_bai','ma_bl','ma_bao_cao','ma_tac_gia','ma_nguoi_tao','ma_chu_so_huu','ma_nguoi_bao_cao','tao_luc')
      AND v.value IS DISTINCT FROM to_jsonb(NEW)->v.key)
      OR (TG_TABLE_NAME='cong_thuc' AND (to_jsonb(NEW)->'ma_ct',to_jsonb(NEW)->'ma_mon') IS DISTINCT FROM (to_jsonb(OLD)->'ma_ct',to_jsonb(OLD)->'ma_mon'))
      OR (TG_TABLE_NAME='quan_an' AND to_jsonb(NEW)->'ma_quan' IS DISTINCT FROM to_jsonb(OLD)->'ma_quan') THEN
      RAISE EXCEPTION 'Identity, creator and creation timestamp are immutable' USING ERRCODE='42501';
    END IF;
  END IF;
  CASE TG_TABLE_NAME
  WHEN 'nguoi_dung' THEN
    IF TG_OP <> 'UPDATE' THEN RAISE EXCEPTION 'Profiles are created by Auth' USING ERRCODE='42501'; END IF;
    IF NOT admin AND (OLD.ma_nd<>actor OR NEW.vai_tro<>OLD.vai_tro OR NEW.trang_thai<>OLD.trang_thai) THEN
      RAISE EXCEPTION 'Cannot change account privileges' USING ERRCODE='42501';
    END IF;
    IF admin AND OLD.ma_nd<>actor AND (NEW.ten_hien_thi,NEW.anh_dai_dien) IS DISTINCT FROM (OLD.ten_hien_thi,OLD.anh_dai_dien) THEN
      RAISE EXCEPTION 'Cannot edit another user profile' USING ERRCODE='42501';
    END IF;
  WHEN 'quan_an' THEN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Use soft deletion' USING ERRCODE='23514'; END IF;
    IF NEW.ma_chu_so_huu<>actor OR (TG_OP='UPDATE' AND OLD.ma_chu_so_huu<>actor) THEN
      RAISE EXCEPTION 'Only the recorded creator manages this restaurant' USING ERRCODE='42501';
    END IF;
  WHEN 'cong_thuc' THEN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Use soft deletion' USING ERRCODE='23514'; END IF;
    IF NOT admin AND (NEW.ma_nguoi_tao IS DISTINCT FROM actor OR (TG_OP='UPDATE' AND OLD.ma_nguoi_tao IS DISTINCT FROM actor)) THEN
      RAISE EXCEPTION 'Only the creator manages this recipe' USING ERRCODE='42501';
    END IF;
  WHEN 'bai_dang', 'binh_luan' THEN
    IF TG_OP='UPDATE' THEN
      IF OLD.ma_tac_gia<>actor THEN
        IF NOT admin OR NEW.trang_thai NOT IN ('HIDDEN',OLD.trang_thai)
          OR (to_jsonb(NEW)-ARRAY['trang_thai','sua_luc']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['trang_thai','sua_luc']) THEN
          RAISE EXCEPTION 'Moderators may only hide others content' USING ERRCODE='42501';
        END IF;
      ELSIF OLD.trang_thai IN ('HIDDEN','DELETED') AND NEW.trang_thai<>OLD.trang_thai AND NOT admin THEN
        RAISE EXCEPTION 'Cannot restore hidden/deleted content' USING ERRCODE='42501';
      END IF;
    ELSIF NEW.ma_tac_gia<>actor THEN RAISE EXCEPTION 'Cannot impersonate an author' USING ERRCODE='42501'; END IF;
    IF TG_OP='INSERT' AND NEW.trang_thai IN ('HIDDEN','DELETED') THEN RAISE EXCEPTION 'Invalid initial state' USING ERRCODE='23514'; END IF;
    IF TG_OP='UPDATE' AND OLD.trang_thai<>NEW.trang_thai AND NEW.trang_thai='HIDDEN' AND NOT admin THEN
      RAISE EXCEPTION 'Only admins hide content' USING ERRCODE='42501';
    END IF;
    IF TG_TABLE_NAME='binh_luan' AND (TG_OP='INSERT' OR NEW.trang_thai='PUBLIC') THEN
      SELECT trang_thai INTO state FROM public.bai_dang WHERE ma_bai=NEW.ma_bai FOR SHARE;
      IF state IS DISTINCT FROM 'PUBLIC' THEN RAISE EXCEPTION 'Post is not public' USING ERRCODE='23514'; END IF;
    END IF;
  WHEN 'cam_xuc' THEN
    IF TG_OP='DELETE' THEN owner_id:=OLD.ma_nd; ELSE owner_id:=NEW.ma_nd; END IF;
    IF owner_id<>actor THEN RAISE EXCEPTION 'Cannot change another users reaction' USING ERRCODE='42501'; END IF;
    IF TG_OP<>'DELETE' THEN
      SELECT trang_thai INTO state FROM public.bai_dang WHERE ma_bai=NEW.ma_bai FOR SHARE;
      IF state IS DISTINCT FROM 'PUBLIC' THEN RAISE EXCEPTION 'Post is not public' USING ERRCODE='23514'; END IF;
    END IF;
  WHEN 'bao_cao' THEN
    IF TG_OP='INSERT' AND (NEW.ma_nguoi_bao_cao<>actor OR NEW.trang_thai<>'PENDING') THEN
      RAISE EXCEPTION 'Reports must start pending under your identity' USING ERRCODE='42501';
    END IF;
    IF TG_OP='UPDATE' THEN
      IF NOT admin OR OLD.trang_thai<>'PENDING' OR NEW.trang_thai NOT IN ('RESOLVED','DISMISSED')
        OR NEW.ma_nguoi_xu_ly IS DISTINCT FROM actor
        OR (NEW.ma_bai,NEW.ma_bl,NEW.ly_do) IS DISTINCT FROM (OLD.ma_bai,OLD.ma_bl,OLD.ly_do) THEN
        RAISE EXCEPTION 'Only an active admin can resolve a pending report' USING ERRCODE='42501';
      END IF;
      NEW.thoi_diem_xu_ly:=clock_timestamp();
    END IF;
  END CASE;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.initialize_allergy_marker()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.nguyen_lieu_nhom_di_ung(ma_nl) VALUES (NEW.ma_nl);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.nguoi_dung WHERE ma_nd=auth.uid() AND trang_thai='ACTIVE' AND vai_tro='ADMIN')
$function$;

CREATE OR REPLACE FUNCTION app_private.lock_recipe()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP='UPDATE' AND NEW.ma_ct <> OLD.ma_ct THEN
    PERFORM 1 FROM public.cong_thuc WHERE ma_ct IN (OLD.ma_ct,NEW.ma_ct) ORDER BY ma_ct FOR UPDATE;
  ELSE
    PERFORM 1 FROM public.cong_thuc WHERE ma_ct=CASE WHEN TG_OP='DELETE' THEN OLD.ma_ct ELSE NEW.ma_ct END FOR UPDATE;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.owns_post(id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.bai_dang WHERE ma_bai=id AND ma_tac_gia=auth.uid())
$function$;

CREATE OR REPLACE FUNCTION app_private.owns_attachment(post_id bigint, comment_id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT app_private.owns_post(post_id) OR EXISTS (
    SELECT 1 FROM public.binh_luan c JOIN public.bai_dang p USING(ma_bai)
    WHERE c.ma_bl=comment_id AND c.ma_tac_gia=auth.uid() AND c.trang_thai='PUBLIC' AND p.trang_thai='PUBLIC'
  )
$function$;

CREATE OR REPLACE FUNCTION app_private.owns_recipe(id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.cong_thuc WHERE ma_ct=id AND ma_nguoi_tao=auth.uid())
$function$;

CREATE OR REPLACE FUNCTION app_private.owns_restaurant(id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.quan_an WHERE ma_quan=id AND ma_chu_so_huu=auth.uid())
$function$;

CREATE OR REPLACE FUNCTION app_private.protect_ingredient_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF EXISTS (SELECT 1 FROM public.nguyen_lieu n WHERE n.ten_khong_dau=OLD.ten_khong_dau AND n.ma_nl=OLD.ma_nl)
 AND (TG_OP='DELETE' OR NEW.ma_nl<>OLD.ma_nl OR NEW.ten_goi<>OLD.ten_goi) THEN
 RAISE EXCEPTION 'Canonical name registry entry is required' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.public_post(id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.bai_dang WHERE ma_bai=id AND trang_thai='PUBLIC')
$function$;

CREATE OR REPLACE FUNCTION app_private.read_attachment(post_id bigint, comment_id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT app_private.is_admin() OR EXISTS (
    SELECT 1 FROM public.bai_dang p WHERE p.ma_bai=post_id
      AND (p.trang_thai='PUBLIC' OR (app_private.active_user() AND p.ma_tac_gia=auth.uid()))
  ) OR EXISTS (
    SELECT 1 FROM public.binh_luan c JOIN public.bai_dang p USING(ma_bai) WHERE c.ma_bl=comment_id
      AND ((c.trang_thai='PUBLIC' AND p.trang_thai='PUBLIC') OR (app_private.active_user() AND c.ma_tac_gia=auth.uid()))
  )
$function$;

CREATE OR REPLACE FUNCTION app_private.refresh_ingredient_completeness()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ids bigint[]; target bigint;
BEGIN
  IF TG_TABLE_NAME='cong_thuc' THEN ids:=ARRAY[NEW.ma_ct];
  ELSIF TG_OP='INSERT' THEN ids:=ARRAY[NEW.ma_ct];
  ELSIF TG_OP='DELETE' THEN ids:=ARRAY[OLD.ma_ct];
  ELSE ids:=ARRAY[OLD.ma_ct,NEW.ma_ct]; END IF;
  FOREACH target IN ARRAY ids LOOP
    UPDATE public.cong_thuc c SET trang_thai_thanh_phan='INCOMPLETE'
    WHERE c.ma_ct=target AND c.trang_thai_thanh_phan='COMPLETE' AND (
      NOT EXISTS (SELECT 1 FROM public.ct_nguyen_lieu i WHERE i.ma_ct=c.ma_ct)
      OR EXISTS (SELECT 1 FROM public.ct_nguyen_lieu i WHERE i.ma_ct=c.ma_ct AND NOT (
        (i.so_luong IS NOT NULL AND i.so_luong>0 AND coalesce(i.don_vi ~ '[^[:space:]]',false))
        OR (i.so_luong IS NULL AND coalesce(i.ghi_chu ~ '[^[:space:]]',false))
      ))
    );
  END LOOP;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION app_private.register_ingredient_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE target bigint;
BEGIN
 INSERT INTO public.nguyen_lieu_dong_nghia(ten_goi,ma_nl) VALUES (NEW.ten_nl,NEW.ma_nl)
 ON CONFLICT (ten_khong_dau) DO UPDATE SET ten_goi=nguyen_lieu_dong_nghia.ten_goi
 RETURNING ma_nl INTO target;
 IF target<>NEW.ma_nl THEN RAISE EXCEPTION 'Ingredient name is already an alias' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.retain_moderation_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN RAISE EXCEPTION 'Moderation history is append-only' USING ERRCODE='23514'; END $function$;

CREATE OR REPLACE FUNCTION app_private.stamp_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF TG_TABLE_NAME='thuc_don' THEN NEW.cap_nhat_luc:=clock_timestamp();
  ELSE NEW.sua_luc:=clock_timestamp(); END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION app_private.validate_relations()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE state text; role_name text; account_state text;
BEGIN
  IF TG_TABLE_NAME='cam_xuc' OR (TG_TABLE_NAME='binh_luan' AND (TG_OP='INSERT' OR to_jsonb(NEW)->>'trang_thai'='PUBLIC')) THEN
    SELECT trang_thai INTO state FROM public.bai_dang WHERE ma_bai=NEW.ma_bai FOR SHARE;
    IF state IS DISTINCT FROM 'PUBLIC' THEN RAISE EXCEPTION 'Post is not public' USING ERRCODE='23514'; END IF;
  ELSIF TG_TABLE_NAME='bao_cao' AND NEW.trang_thai<>'PENDING' THEN
    -- Validate at decision time; demoting a moderator later must not invalidate history.
    IF TG_OP='INSERT' OR (NEW.ma_nguoi_xu_ly,NEW.trang_thai) IS DISTINCT FROM (OLD.ma_nguoi_xu_ly,OLD.trang_thai) THEN
      SELECT vai_tro,trang_thai INTO role_name,account_state FROM public.nguoi_dung WHERE ma_nd=NEW.ma_nguoi_xu_ly FOR SHARE;
      IF role_name IS DISTINCT FROM 'ADMIN' OR account_state IS DISTINCT FROM 'ACTIVE' THEN
        RAISE EXCEPTION 'Resolver must be an active admin' USING ERRCODE='23514'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.catalog_recipe_is_public(p_recipe_id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.cong_thuc c
    JOIN public.mon_an m ON m.ma_mon = c.ma_mon
    WHERE c.ma_ct = p_recipe_id
      AND c.trang_thai = 'ACTIVE'
      AND m.trang_thai = 'ACTIVE'
      AND NOT EXISTS (
        SELECT 1
        FROM public.bai_dang b
        WHERE b.ma_ct = c.ma_ct
          AND (b.trang_thai <> 'PUBLIC' OR b.loai_bai <> 'RECIPE')
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.create_post_comment(p_post_id bigint, p_content text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.create_post_with_recipe(p_dish_id bigint, p_title text, p_content text, p_ingredients jsonb, p_steps jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_ct bigint;
  v_post bigint;
  v_item jsonb;
  v_nl bigint;
  v_name text;
begin
  -- Người đăng luôn lấy từ token (auth.uid()), không nhận từ client
  if v_uid is null then
    raise exception 'ERR_UNAUTHORIZED';
  end if;

  select trang_thai into v_status from nguoi_dung where ma_nd = v_uid;
  if v_status is distinct from 'ACTIVE' then
    raise exception 'ERR_FORBIDDEN';
  end if;

  if not exists (select 1 from mon_an where ma_mon = p_dish_id and trang_thai = 'ACTIVE') then
    raise exception 'ERR_DISH_NOT_FOUND';
  end if;

  -- 1. Công thức
  insert into cong_thuc (ma_mon, ma_nguoi_tao, ten_ct)
  values (p_dish_id, v_uid, p_title)
  returning ma_ct into v_ct;

  -- 2. Nguyên liệu (dùng ingredient_id, hoặc tìm/tạo theo tên)
  for v_item in select e from jsonb_array_elements(p_ingredients) as e loop
    v_nl := null;

    if nullif(v_item->>'ingredient_id', '') is not null then
      select ma_nl into v_nl from nguyen_lieu
      where ma_nl = (v_item->>'ingredient_id')::bigint;
      if v_nl is null then
        raise exception 'ERR_INGREDIENT_NOT_FOUND';
      end if;
    else
      v_name := btrim(v_item->>'name');
      -- Dictionary migration adds exact accent-insensitive / synonym resolution.
      -- Keep this standalone Sprint 1 script usable before that migration is installed.
      if to_regprocedure('public.resolve_ingredient(text)') is not null then
        v_nl := public.resolve_ingredient(v_name);
      else
        select ma_nl into v_nl from nguyen_lieu
        where lower(ten_nl) = lower(v_name) limit 1;
      end if;
      if v_nl is null then
        begin
          insert into nguyen_lieu (ten_nl) values (v_name)
          returning ma_nl into v_nl;
        exception when unique_violation then
          -- Concurrent creators may have registered the same name or alias.
          if to_regprocedure('public.resolve_ingredient(text)') is not null then
            v_nl := public.resolve_ingredient(v_name);
          else
            select ma_nl into v_nl from nguyen_lieu where lower(ten_nl)=lower(v_name);
          end if;
          if v_nl is null then raise; end if;
        end;
      end if;
    end if;

    begin
      insert into ct_nguyen_lieu (ma_ct, ma_nl, so_luong, don_vi, vai_tro_nl)
      values (
        v_ct,
        v_nl,
        nullif(v_item->>'quantity', '')::numeric,
        nullif(btrim(v_item->>'unit'), ''),
        coalesce(nullif(v_item->>'role', ''), 'SECONDARY')
      );
    exception when unique_violation then
      raise exception 'ERR_INGREDIENT_DUPLICATE';
    end;
  end loop;

  -- 3. Các bước (stt theo thứ tự mảng)
  insert into buoc_cong_thuc (ma_ct, stt, noi_dung)
  select v_ct, s.ord::int, btrim(s.val->>'content')
  from jsonb_array_elements(p_steps) with ordinality as s(val, ord);

  -- 4. Bài đăng
  insert into bai_dang (ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
  values (
    v_uid, 'RECIPE', v_ct, p_title,
    coalesce(nullif(btrim(p_content), ''), p_title),
    'PUBLIC'
  )
  returning ma_bai into v_post;

  -- 5. Trả về dữ liệu bài vừa tạo theo đúng cấu trúc contract
  return (
    select jsonb_build_object(
      'id', b.ma_bai,
      'title', b.tieu_de,
      'content', b.noi_dung,
      'created_at', b.tao_luc,
      'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
      'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
      'ingredients', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'ingredient_id', n.ma_nl,
                 'name', n.ten_nl,
                 'quantity', ci.so_luong,
                 'unit', ci.don_vi,
                 'role', ci.vai_tro_nl
               ) order by ci.vai_tro_nl, n.ten_nl), '[]'::jsonb)
        from ct_nguyen_lieu ci
        join nguyen_lieu n on n.ma_nl = ci.ma_nl
        where ci.ma_ct = v_ct
      ),
      'steps', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'order', s.stt,
                 'content', s.noi_dung
               ) order by s.stt), '[]'::jsonb)
        from buoc_cong_thuc s
        where s.ma_ct = v_ct
      )
    )
    from bai_dang b
    join mon_an m on m.ma_mon = p_dish_id
    join nguoi_dung u on u.ma_nd = b.ma_tac_gia
    where b.ma_bai = v_post
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_user_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 insert into public.nguoi_dung(ma_nd,ten_hien_thi) values(new.id,coalesce(nullif(new.raw_user_meta_data->>'display_name',''),'Người dùng')) on conflict do nothing;
 return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.get_catalog_dish(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH public_recipes AS (
    -- Q17: source recipe completeness from the canonical DB view.
    SELECT c.*
    FROM public.thong_tin_cong_thuc c
    WHERE c.ma_mon = p_id
      AND public.catalog_recipe_is_public(c.ma_ct)
  ),
  ingredient_counts AS (
    SELECT ci.ma_ct, count(*)::integer AS n
    FROM public.ct_nguyen_lieu ci
    JOIN public_recipes c USING (ma_ct)
    GROUP BY ci.ma_ct
  )
  SELECT jsonb_build_object(
    'id', m.ma_mon,
    'name', m.ten_mon,
    'description', m.mo_ta_ngan,
    'image_url', m.hinh_anh,
    'cook_time_minutes', (SELECT min(c.thoi_gian_phut) FROM public_recipes c),
    'flavor', null::text,
    'region', m.vung_mien,
    -- Q15 output: return API tag codes, not raw DB slug values.
    'tags', coalesce((
      SELECT jsonb_agg(upper(replace(t.slug, '-', '_')) ORDER BY t.slug)
      FROM public.mon_an_tag mt
      JOIN public.tag t ON t.ma_tag = mt.ma_tag
      WHERE mt.ma_mon = m.ma_mon
    ), '[]'::jsonb),
    'recipes', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', c.ma_ct,
          'dish_id', c.ma_mon,
          'name', c.ten_ct,
          'servings', null::integer,
          'prep_time_minutes', c.thoi_gian_phut,
          'ingredient_count', coalesce(ic.n, 0),
          -- Q17: exactly the same rule used by recipe detail.
          'incomplete', NOT c.du_thong_tin_huong_dan
        ) ORDER BY c.ma_ct
      )
      FROM public_recipes c
      LEFT JOIN ingredient_counts ic ON ic.ma_ct = c.ma_ct
    ), '[]'::jsonb)
  )
  FROM public.mon_an m
  WHERE m.ma_mon = p_id AND m.trang_thai = 'ACTIVE';
$function$;

CREATE OR REPLACE FUNCTION public.get_catalog_recipe(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', c.ma_ct,
    'dish_id', c.ma_mon,
    'name', c.ten_ct,
    'servings', null::integer,
    'prep_time_minutes', c.thoi_gian_phut,
    -- Q17: use the canonical view, matching get_catalog_dish.
    'incomplete', NOT c.du_thong_tin_huong_dan,
    'ingredients', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'ingredient_id', n.ma_nl,
          'name', n.ten_nl,
          'quantity', i.so_luong,
          'unit', i.don_vi,
          'role', i.vai_tro_nl
        ) ORDER BY n.ten_nl, n.ma_nl
      )
      FROM public.ct_nguyen_lieu i
      JOIN public.nguyen_lieu n ON n.ma_nl = i.ma_nl
      WHERE i.ma_ct = c.ma_ct
    ), '[]'::jsonb),
    'steps', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'order', s.stt,
          'content', s.noi_dung
        ) ORDER BY s.stt
      )
      FROM public.buoc_cong_thuc s
      WHERE s.ma_ct = c.ma_ct
    ), '[]'::jsonb)
  )
  FROM public.thong_tin_cong_thuc c
  WHERE c.ma_ct = p_id
    AND public.catalog_recipe_is_public(c.ma_ct);
$function$;

CREATE OR REPLACE FUNCTION public.get_public_post(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', b.ma_bai,
    'title', b.tieu_de,
    'content', b.noi_dung,
    'created_at', b.tao_luc,
    'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
    'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi),
    'ingredients', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'ingredient_id', n.ma_nl,
               'name', n.ten_nl,
               'quantity', ci.so_luong,
               'unit', ci.don_vi,
               'role', ci.vai_tro_nl
             ) order by ci.vai_tro_nl, n.ten_nl), '[]'::jsonb)
      from ct_nguyen_lieu ci
      join nguyen_lieu n on n.ma_nl = ci.ma_nl
      where ci.ma_ct = b.ma_ct
    ),
    'steps', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'order', s.stt,
               'content', s.noi_dung
             ) order by s.stt), '[]'::jsonb)
      from buoc_cong_thuc s
      where s.ma_ct = b.ma_ct
    )
  )
  from bai_dang b
  join cong_thuc c on c.ma_ct = b.ma_ct
  join mon_an m on m.ma_mon = c.ma_mon
  join nguoi_dung u on u.ma_nd = b.ma_tac_gia
  where b.ma_bai = p_id
    and b.loai_bai = 'RECIPE'
    and b.trang_thai = 'PUBLIC';
$function$;

CREATE OR REPLACE FUNCTION public.get_public_posts(p_page integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'total', (
      select count(*) from bai_dang
      where loai_bai = 'RECIPE' and trang_thai = 'PUBLIC'
    ),
    'data', coalesce((
      select jsonb_agg(p.item order by p.tao_luc desc, p.ma_bai desc)
      from (
        select b.ma_bai, b.tao_luc,
               jsonb_build_object(
                 'id', b.ma_bai,
                 'title', b.tieu_de,
                 'created_at', b.tao_luc,
                 'dish', jsonb_build_object('id', m.ma_mon, 'name', m.ten_mon),
                 'author', jsonb_build_object('id', u.ma_nd, 'display_name', u.ten_hien_thi)
               ) as item
        from bai_dang b
        join cong_thuc c on c.ma_ct = b.ma_ct
        join mon_an m on m.ma_mon = c.ma_mon
        join nguoi_dung u on u.ma_nd = b.ma_tac_gia
        where b.loai_bai = 'RECIPE' and b.trang_thai = 'PUBLIC'
        order by b.tao_luc desc, b.ma_bai desc
        limit p_limit offset (p_page - 1) * p_limit
      ) p
    ), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.hide_report(report_id bigint, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE previous_reason text:=current_setting('app.moderation_reason',true);
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF reason IS NULL OR reason !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.moderation_reason',reason,true);
  UPDATE public.bao_cao SET an_luc=clock_timestamp() WHERE ma_bao_cao=report_id AND an_luc IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Visible report not found' USING ERRCODE='P0002'; END IF;
  PERFORM set_config('app.moderation_reason',coalesce(previous_reason,''),true);
END $function$;

CREATE OR REPLACE FUNCTION public.match_dishes_v2(p_ingredient_ids bigint[], p_include_pantry boolean DEFAULT false, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0, p_allergy_group_ids bigint[] DEFAULT '{}'::bigint[])
 RETURNS TABLE(ma_mon bigint, ten_mon text, ma_ct bigint, ten_ct text, match_percent numeric, matched_weight bigint, total_weight bigint, missing_count integer, missing_ingredients jsonb, readiness text, is_incomplete boolean, unknown_allergy_ingredients bigint[])
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 IF p_ingredient_ids IS NULL OR cardinality(p_ingredient_ids)>1000 OR EXISTS (
   SELECT 1 FROM unnest(p_ingredient_ids) x(id)
   WHERE id IS NULL OR NOT EXISTS (SELECT 1 FROM public.nguyen_lieu n WHERE n.ma_nl=x.id)
 ) THEN
   RAISE EXCEPTION 'Use 0..1000 canonical ingredient IDs; null/unknown IDs are invalid' USING ERRCODE='22023';
 END IF;
 IF p_include_pantry IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500
   OR p_offset IS NULL OR p_offset<0 THEN
   RAISE EXCEPTION 'Pantry must be boolean; limit 1..500; offset >= 0' USING ERRCODE='22023';
 END IF;
 PERFORM * FROM public.recipe_allergy_assessment(NULL,p_allergy_group_ids);
 RETURN QUERY
 WITH available AS MATERIALIZED (
   SELECT unnest(p_ingredient_ids) AS id
   UNION SELECT n.ma_nl FROM public.nguyen_lieu n WHERE p_include_pantry AND n.la_gia_vi_co_ban
 ), candidates AS (
   SELECT m.ma_mon,m.ten_mon,c.ma_ct,c.ten_ct,c.thoi_gian_phut,c.trang_thai_thanh_phan,c.ma_nguoi_tao
   FROM public.mon_an m
   LEFT JOIN public.cong_thuc c ON c.ma_mon=m.ma_mon AND c.trang_thai='ACTIVE'
   WHERE m.trang_thai='ACTIVE'
     AND (SELECT NOT a.excluded FROM public.recipe_allergy_assessment(c.ma_ct,p_allergy_group_ids) a)
 ), scored AS (
   SELECT c.ma_mon,c.ten_mon,c.ma_ct,c.ten_ct,
     coalesce(sum(CASE WHEN a.id IS NOT NULL THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN 2 ELSE 1 END ELSE 0 END),0)::bigint AS matched,
     coalesce(sum(CASE WHEN i.ma_nl IS NOT NULL THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN 2 ELSE 1 END ELSE 0 END),0)::bigint AS total,
     count(*) FILTER (WHERE i.ma_nl IS NOT NULL AND a.id IS NULL)::integer AS missing,
     coalesce(jsonb_agg(jsonb_build_object('ma_nl',i.ma_nl,'ten_nl',n.ten_nl,
       'role',i.vai_tro_nl,'so_luong',i.so_luong,'don_vi',i.don_vi,'ghi_chu',i.ghi_chu) ORDER BY i.ma_nl)
       FILTER (WHERE i.ma_nl IS NOT NULL AND a.id IS NULL),'[]'::jsonb) AS missing_list,
     (c.ma_ct IS NULL OR c.trang_thai_thanh_phan IS DISTINCT FROM 'COMPLETE'
       OR count(i.ma_nl)=0 OR c.thoi_gian_phut IS NULL
       OR (c.ma_nguoi_tao IS NOT NULL AND NOT coalesce(bool_or(i.vai_tro_nl='PRIMARY'),false))
       OR NOT EXISTS (SELECT 1 FROM public.buoc_cong_thuc b WHERE b.ma_ct=c.ma_ct)
       OR coalesce(bool_or(i.ma_nl IS NOT NULL AND NOT (
         (i.so_luong IS NOT NULL AND i.so_luong>0 AND coalesce(i.don_vi ~ '[^[:space:]]',false))
         OR (i.so_luong IS NULL AND coalesce(i.ghi_chu ~ '[^[:space:]]',false))
       )),false)) AS incomplete
   FROM candidates c LEFT JOIN public.ct_nguyen_lieu i ON i.ma_ct=c.ma_ct
   LEFT JOIN public.nguyen_lieu n ON n.ma_nl=i.ma_nl
   LEFT JOIN available a ON a.id=i.ma_nl
   GROUP BY c.ma_mon,c.ten_mon,c.ma_ct,c.ten_ct,c.thoi_gian_phut,c.trang_thai_thanh_phan,c.ma_nguoi_tao
 ), ranked AS (
   SELECT s.*,100::numeric*s.matched/nullif(s.total,0) AS percent,
     row_number() OVER (PARTITION BY s.ma_mon ORDER BY s.incomplete,
       100::numeric*s.matched/nullif(s.total,0) DESC NULLS LAST,s.missing,s.ma_ct) AS choice
   FROM scored s
 )
 SELECT r.ma_mon,r.ten_mon,r.ma_ct,r.ten_ct,round(r.percent,2),r.matched,r.total,
   r.missing,r.missing_list,
   CASE WHEN r.incomplete THEN 'INCOMPLETE' WHEN r.missing=0 THEN 'COOK_NOW'
     WHEN r.missing<=2 THEN 'MISSING_1_2' ELSE 'NEED_SHOPPING' END,
   r.incomplete,a.unknown_ingredient_ids
 FROM ranked r CROSS JOIN LATERAL public.recipe_allergy_assessment(r.ma_ct,p_allergy_group_ids) a WHERE r.choice=1
 ORDER BY r.incomplete,r.percent DESC NULLS LAST,r.missing,r.ma_mon
 LIMIT p_limit OFFSET p_offset;
END $function$;

CREATE OR REPLACE FUNCTION public.match_dishes(p_ingredient_ids bigint[], p_include_pantry boolean DEFAULT false, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
 RETURNS TABLE(ma_mon bigint, ten_mon text, ma_ct bigint, ten_ct text, match_percent numeric, matched_weight bigint, total_weight bigint, missing_count integer, missing_ingredients jsonb, readiness text, is_incomplete boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT v.ma_mon,v.ten_mon,v.ma_ct,v.ten_ct,v.match_percent,v.matched_weight,v.total_weight,
 v.missing_count,v.missing_ingredients,v.readiness,v.is_incomplete
 FROM public.match_dishes_v2(p_ingredient_ids,p_include_pantry,p_limit,p_offset,'{}'::bigint[]) v
$function$;

CREATE OR REPLACE FUNCTION public.match_recipes(ingredient_ids bigint[], primary_weight numeric DEFAULT 2, secondary_weight numeric DEFAULT 1)
 RETURNS TABLE(ma_ct bigint, ma_mon bigint, ten_ct text, match_score numeric, missing_ingredients jsonb, ingredient_information_complete boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
  IF ingredient_ids IS NULL OR cardinality(ingredient_ids)=0 OR EXISTS (
    SELECT 1 FROM unnest(ingredient_ids) x(id) WHERE id IS NULL OR NOT EXISTS (SELECT 1 FROM public.nguyen_lieu n WHERE n.ma_nl=x.id)
  ) THEN RAISE EXCEPTION 'Provide at least one valid ingredient; unknown IDs are rejected' USING ERRCODE='22023'; END IF;
  IF primary_weight IS NULL OR secondary_weight IS NULL OR primary_weight<=0 OR secondary_weight<=0 THEN
    RAISE EXCEPTION 'Weights must be positive' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT c.ma_ct,c.ma_mon,c.ten_ct,
    round(100*sum(CASE WHEN i.ma_nl=ANY(ingredient_ids) THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN primary_weight ELSE secondary_weight END ELSE 0 END)
      /sum(CASE i.vai_tro_nl WHEN 'PRIMARY' THEN primary_weight ELSE secondary_weight END),2),
    coalesce(jsonb_agg(jsonb_build_object('ma_nl',i.ma_nl,'ten_nl',n.ten_nl,'so_luong',i.so_luong,'don_vi',i.don_vi,'ghi_chu',i.ghi_chu) ORDER BY i.ma_nl)
      FILTER (WHERE NOT i.ma_nl=ANY(ingredient_ids)),'[]'::jsonb),c.trang_thai_thanh_phan='COMPLETE'
  FROM public.cong_thuc c JOIN public.mon_an m ON m.ma_mon=c.ma_mon
    JOIN public.ct_nguyen_lieu i ON i.ma_ct=c.ma_ct JOIN public.nguyen_lieu n ON n.ma_nl=i.ma_nl
  WHERE c.trang_thai='ACTIVE' AND m.trang_thai='ACTIVE'
    AND (SELECT NOT a.excluded FROM public.recipe_allergy_assessment(c.ma_ct) a)
  GROUP BY c.ma_ct,c.ma_mon,c.ten_ct,c.trang_thai_thanh_phan
  HAVING bool_or(i.ma_nl=ANY(ingredient_ids)) ORDER BY 4 DESC,c.ma_ct;
END $function$;

CREATE OR REPLACE FUNCTION public.moderate_content(target_type text, target_id bigint, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF reason IS NULL OR reason !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.moderation_reason',reason,true);
  IF target_type='POST' THEN UPDATE public.bai_dang SET trang_thai='HIDDEN' WHERE ma_bai=target_id AND trang_thai<>'DELETED';
  ELSIF target_type='COMMENT' THEN UPDATE public.binh_luan SET trang_thai='HIDDEN' WHERE ma_bl=target_id AND trang_thai<>'DELETED';
  ELSE RAISE EXCEPTION 'Target must be POST or COMMENT' USING ERRCODE='22023'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Content not found' USING ERRCODE='P0002'; END IF;
  PERFORM set_config('app.moderation_reason','',true);
END $function$;

CREATE OR REPLACE FUNCTION public.nearby_restaurants(latitude double precision, longitude double precision, radius_metres double precision)
 RETURNS TABLE(ma_quan bigint, ten_quan text, dia_chi text, distance_metres double precision)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
  IF latitude IS NULL OR longitude IS NULL OR radius_metres IS NULL OR latitude NOT BETWEEN -90 AND 90
    OR longitude NOT BETWEEN -180 AND 180 OR radius_metres<=0 OR radius_metres='Infinity'::float8 THEN
    RAISE EXCEPTION 'Valid coordinates and a positive finite radius required' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT q.ma_quan,q.ten_quan,q.dia_chi,d.metres
  FROM public.quan_an q CROSS JOIN LATERAL (
    SELECT 6371000*2*asin(sqrt(least(1::float8,power(sin(radians(q.vi_do::float8-latitude)/2),2)
      +cos(radians(latitude))*cos(radians(q.vi_do::float8))*power(sin(radians(q.kinh_do::float8-longitude)/2),2)))) AS metres
  ) d WHERE q.trang_thai='ACTIVE' AND d.metres<=radius_metres ORDER BY d.metres,q.ma_quan;
END $function$;

CREATE OR REPLACE FUNCTION public.recipe_allergy_assessment(p_recipe_id bigint, p_group_ids bigint[] DEFAULT '{}'::bigint[])
 RETURNS TABLE(excluded boolean, unknown_ingredient_ids bigint[])
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE effective_groups bigint[]; filtering boolean;
BEGIN
  IF p_group_ids IS NULL OR cardinality(p_group_ids)>1000 OR EXISTS (
    SELECT 1 FROM unnest(p_group_ids) x(id) WHERE id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.nhom_di_ung g WHERE g.ma_nhom=x.id)
  ) THEN RAISE EXCEPTION 'Use up to 1000 valid allergy group IDs' USING ERRCODE='22023'; END IF;
  IF p_recipe_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cong_thuc c WHERE c.ma_ct=p_recipe_id) THEN
    RETURN;
  END IF;
  SELECT coalesce(array_agg(DISTINCT id),'{}'::bigint[]) INTO effective_groups FROM (
    SELECT unnest(p_group_ids) id UNION SELECT h.ma_nhom FROM public.han_che_an_uong h
    WHERE h.ma_nd=auth.uid() AND h.ma_nhom IS NOT NULL
  ) g;
  filtering:=cardinality(effective_groups)>0 OR EXISTS (
    SELECT 1 FROM public.han_che_an_uong h WHERE h.ma_nd=auth.uid() AND h.ma_nl IS NOT NULL);
  RETURN QUERY SELECT EXISTS (
    SELECT 1 FROM public.ct_nguyen_lieu i WHERE i.ma_ct=p_recipe_id AND (
      EXISTS (SELECT 1 FROM public.han_che_an_uong h WHERE h.ma_nd=auth.uid() AND h.ma_nl=i.ma_nl)
      OR EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a
        WHERE a.ma_nl=i.ma_nl AND a.ma_nhom=ANY(effective_groups) AND NOT a.chua_ro)
    )
  ), CASE WHEN filtering THEN ARRAY(
    SELECT i.ma_nl FROM public.ct_nguyen_lieu i WHERE i.ma_ct=p_recipe_id AND (
      NOT EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a WHERE a.ma_nl=i.ma_nl)
      OR EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a WHERE a.ma_nl=i.ma_nl AND a.chua_ro)
    ) ORDER BY i.ma_nl
  ) ELSE '{}'::bigint[] END;
END $function$;

CREATE OR REPLACE FUNCTION public.resolve_ingredient(p_name text)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT ma_nl FROM public.nguyen_lieu_dong_nghia WHERE ten_khong_dau=public.normalize_ingredient_name(p_name)
$function$;

CREATE OR REPLACE FUNCTION public.resolve_report(report_id bigint, decision text, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r public.bao_cao;
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF decision IS NULL OR decision NOT IN ('RESOLVED','DISMISSED') OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Valid decision and reason required' USING ERRCODE='22023'; END IF;
  SELECT * INTO r FROM public.bao_cao WHERE ma_bao_cao=report_id FOR UPDATE;
  IF NOT FOUND OR r.trang_thai<>'PENDING' THEN RAISE EXCEPTION 'Pending report not found' USING ERRCODE='P0002'; END IF;
  IF decision='RESOLVED' THEN
    PERFORM public.moderate_content(CASE WHEN r.ma_bai IS NOT NULL THEN 'POST' ELSE 'COMMENT' END,coalesce(r.ma_bai,r.ma_bl),reason);
  END IF;
  UPDATE public.bao_cao SET trang_thai=decision,ma_nguoi_xu_ly=auth.uid(),thoi_diem_xu_ly=clock_timestamp(),ly_do_xu_ly=reason
    WHERE ma_bao_cao=report_id;
END $function$;

CREATE OR REPLACE FUNCTION public.saved_dishes()
 RETURNS TABLE(ma_mon bigint, ten_mon text, hinh_anh text, khong_con_kha_dung boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT f.ma_mon,m.ten_mon,m.hinh_anh,(m.ma_mon IS NULL OR m.trang_thai<>'ACTIVE')
  FROM public.mon_yeu_thich f LEFT JOIN public.mon_an m ON m.ma_mon=f.ma_mon
  WHERE f.ma_nd=auth.uid() ORDER BY f.tao_luc DESC,f.ma_mon
$function$;

CREATE OR REPLACE FUNCTION public.search_catalog_dishes(p_search text DEFAULT NULL::text, p_tag_codes text[] DEFAULT '{}'::text[], p_category text DEFAULT NULL::text, p_flavor text DEFAULT NULL::text, p_max_cook_time integer DEFAULT NULL::integer, p_ingredient_ids bigint[] DEFAULT '{}'::bigint[], p_page integer DEFAULT 1, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF p_page IS NULL OR p_page < 1
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
     OR (p_max_cook_time IS NOT NULL
         AND p_max_cook_time NOT BETWEEN 1 AND 1440)
     OR p_tag_codes IS NULL OR p_ingredient_ids IS NULL THEN
    RAISE EXCEPTION 'Invalid search parameters' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_ingredient_ids) x(id)
    WHERE x.id IS NULL OR x.id < 1 OR NOT EXISTS (
      SELECT 1 FROM public.nguyen_lieu n WHERE n.ma_nl = x.id
    )
  ) THEN
    RAISE EXCEPTION 'Unknown ingredient' USING ERRCODE = '22023';
  END IF;

  RETURN (
    WITH filtered AS (
      SELECT m.ma_mon, m.ten_mon, m.mo_ta_ngan, m.hinh_anh
      FROM public.mon_an m
      WHERE m.trang_thai = 'ACTIVE'
        AND (
          nullif(btrim(coalesce(p_search, '')), '') IS NULL
          OR extensions.unaccent(lower(m.ten_mon)) LIKE
            ('%' || replace(
              replace(
                replace(extensions.unaccent(lower(btrim(p_search))),
                        E'\\', E'\\\\'),
                '%', E'\\%'),
              '_', E'\\_') || '%') ESCAPE E'\\'
        )
        -- Optional taxonomy filter retained for compatibility with this SQL signature.
        AND (p_category IS NULL OR EXISTS (
          SELECT 1
          FROM public.mon_an_thuoc_tinh mt
          JOIN public.thuoc_tinh_mon tt ON tt.ma_tt = mt.ma_tt
          WHERE mt.ma_mon = m.ma_mon
            AND upper(extensions.unaccent(replace(tt.nhom_tt, ' ', '_')))
              IN ('LOAI_MON', 'LOAI', 'CATEGORY', 'TYPE')
            AND upper(extensions.unaccent(replace(tt.gia_tri, ' ', '_'))) = p_category
        ))
        AND (p_flavor IS NULL OR EXISTS (
          SELECT 1
          FROM public.mon_an_thuoc_tinh mt
          JOIN public.thuoc_tinh_mon tt ON tt.ma_tt = mt.ma_tt
          WHERE mt.ma_mon = m.ma_mon
            AND upper(extensions.unaccent(replace(tt.nhom_tt, ' ', '_')))
              IN ('KHAU_VI', 'KHAUVI', 'FLAVOR')
            AND upper(extensions.unaccent(replace(tt.gia_tri, ' ', '_'))) = p_flavor
        ))
        -- Q15 input: TROI_MUA -> tag.slug 'troi-mua'. All requested tags must match.
        AND NOT EXISTS (
          SELECT 1
          FROM unnest(p_tag_codes) requested(code)
          WHERE NOT EXISTS (
            SELECT 1
            FROM public.mon_an_tag mat
            JOIN public.tag t ON t.ma_tag = mat.ma_tag
            WHERE mat.ma_mon = m.ma_mon
              AND upper(replace(t.slug, '-', '_')) = requested.code
          )
        )
        -- Dish cook time = minimum time of its public active recipes.
        AND (p_max_cook_time IS NULL OR (
          SELECT min(c.thoi_gian_phut)
          FROM public.cong_thuc c
          WHERE c.ma_mon = m.ma_mon
            AND public.catalog_recipe_is_public(c.ma_ct)
        ) <= p_max_cook_time)
        -- Each selected ingredient must belong to the same public recipe.
        AND (cardinality(p_ingredient_ids) = 0 OR EXISTS (
          SELECT 1
          FROM public.cong_thuc c
          WHERE c.ma_mon = m.ma_mon
            AND public.catalog_recipe_is_public(c.ma_ct)
            AND NOT EXISTS (
              SELECT 1
              FROM unnest(p_ingredient_ids) requested(id)
              WHERE NOT EXISTS (
                SELECT 1
                FROM public.ct_nguyen_lieu ci
                WHERE ci.ma_ct = c.ma_ct AND ci.ma_nl = requested.id
              )
            )
        ))
    ),
    paged AS (
      SELECT *
      FROM filtered
      ORDER BY ten_mon, ma_mon
      LIMIT p_limit OFFSET (p_page::bigint - 1) * p_limit
    )
    SELECT jsonb_build_object(
      'data', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', ma_mon,
            'name', ten_mon,
            'description', mo_ta_ngan,
            'image_url', hinh_anh
          ) ORDER BY ten_mon, ma_mon
        )
        FROM paged
      ), '[]'::jsonb),
      'total', (SELECT count(*) FROM filtered)
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.search_dishes(query_text text DEFAULT ''::text, attribute_ids bigint[] DEFAULT '{}'::bigint[], max_minutes integer DEFAULT NULL::integer, discovery boolean DEFAULT false, excluded_dish_ids bigint[] DEFAULT '{}'::bigint[])
 RETURNS SETOF mon_an
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
  IF max_minutes IS NOT NULL AND max_minutes<=0 THEN RAISE EXCEPTION 'Time must be positive' USING ERRCODE='22023'; END IF;
  IF discovery AND (NOT app_private.active_user() OR NOT EXISTS (SELECT 1 FROM public.so_thich_nguoi_dung WHERE ma_nd=auth.uid())) THEN
    RAISE EXCEPTION 'Discovery requires an active account with saved preferences' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT m.* FROM public.mon_an m WHERE m.trang_thai='ACTIVE'
    AND coalesce(m.hinh_anh ~ '[^[:space:]]',false) AND coalesce(m.mo_ta_ngan ~ '[^[:space:]]',false)
    AND position(lower(coalesce(query_text,'')) IN lower(m.ten_mon))>0
    AND NOT (m.ma_mon=ANY(coalesce(excluded_dish_ids,'{}')))
    AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(attribute_ids,'{}')) a(id)
      WHERE NOT EXISTS (SELECT 1 FROM public.mon_an_thuoc_tinh t WHERE t.ma_mon=m.ma_mon AND t.ma_tt=a.id))
    AND (max_minutes IS NULL OR EXISTS (SELECT 1 FROM public.cong_thuc c WHERE c.ma_mon=m.ma_mon AND c.trang_thai='ACTIVE' AND c.thoi_gian_phut<=max_minutes))
    AND (NOT discovery OR EXISTS (SELECT 1 FROM public.mon_an_thuoc_tinh t WHERE t.ma_mon=m.ma_mon
      AND NOT EXISTS (SELECT 1 FROM public.so_thich_nguoi_dung s WHERE s.ma_nd=auth.uid() AND s.ma_tt=t.ma_tt)))
    ORDER BY (SELECT count(*) FROM public.mon_an_thuoc_tinh t JOIN public.so_thich_nguoi_dung s USING(ma_tt)
      WHERE t.ma_mon=m.ma_mon AND s.ma_nd=auth.uid()) DESC,m.ten_mon,m.ma_mon;
END $function$;

CREATE OR REPLACE FUNCTION public.search_ingredients(p_search text DEFAULT ''::text, p_limit integer DEFAULT 20)
 RETURNS TABLE(ma_nl bigint, ten_nl text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT n.ma_nl,n.ten_nl FROM public.nguyen_lieu n JOIN (
 SELECT DISTINCT a.ma_nl FROM public.nguyen_lieu_dong_nghia a
 WHERE a.ten_khong_dau LIKE replace(replace(replace(public.normalize_ingredient_name(coalesce(p_search,'')),
 chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')||'%' ESCAPE E'\\'
 ) a USING(ma_nl)
 ORDER BY n.ten_khong_dau=public.normalize_ingredient_name(p_search) DESC,n.ten_nl,n.ma_nl
 LIMIT least(greatest(coalesce(p_limit,20),1),100)
$function$;

CREATE OR REPLACE FUNCTION public.search_public_dishes(p_search text DEFAULT NULL::text, p_page integer DEFAULT 1, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'extensions', 'public'
AS $function$
  with filtered as (
    select ma_mon, ten_mon, mo_ta_ngan, hinh_anh
    from public.mon_an
    where trang_thai = 'ACTIVE'
      and (
        nullif(btrim(coalesce(p_search, '')), '') is null
        or unaccent(lower(ten_mon)) like
          '%' ||
          replace(
            replace(
              replace(unaccent(lower(btrim(p_search))), E'\\', E'\\\\'),
              '%',
              E'\\%'
            ),
            '_',
            E'\\_'
          ) ||
          '%' escape E'\\'
      )
  ),
  paged as (
    select ma_mon, ten_mon, mo_ta_ngan, hinh_anh
    from filtered
    order by ten_mon, ma_mon
    offset (greatest(coalesce(p_page, 1), 1) - 1)::bigint
      * least(greatest(coalesce(p_limit, 20), 1), 50)
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select jsonb_build_object(
    'data',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', ma_mon,
            'name', ten_mon,
            'description', mo_ta_ngan,
            'image_url', hinh_anh
          )
          order by ten_mon, ma_mon
        )
        from paged
      ),
      '[]'::jsonb
    ),
    'total',
    (select count(*) from filtered)
  );
$function$;

CREATE OR REPLACE FUNCTION public.set_account_state(user_id uuid, new_state text, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE previous_reason text:=current_setting('app.moderation_reason',true);
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF new_state IS NULL OR new_state NOT IN ('ACTIVE','LOCKED') OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Valid state and reason required' USING ERRCODE='22023'; END IF;
  IF user_id=auth.uid() AND new_state='LOCKED' THEN
    RAISE EXCEPTION 'Cannot lock your own account' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.moderation_reason',reason,true);
  UPDATE public.nguoi_dung SET trang_thai=new_state WHERE ma_nd=user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found' USING ERRCODE='P0002'; END IF;
  PERFORM set_config('app.moderation_reason',coalesce(previous_reason,''),true);
END $function$;

CREATE OR REPLACE FUNCTION public.set_post_reaction(p_post_id bigint, p_liked boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.share_public_post(p_post_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_gia_da_tra_check" CHECK ((gia_da_tra >= (0)::numeric));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_loai_bai_check" CHECK ((loai_bai = ANY (ARRAY['RECIPE'::text, 'REVIEW'::text])));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_loai_bai_domain" CHECK ((loai_bai = ANY ('{RECIPE,REVIEW}'::text[])));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_noi_dung_check" CHECK ((length(btrim(noi_dung)) > 0));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_noi_dung_nonblank" CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_pkey" PRIMARY KEY (ma_bai);

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_target" CHECK ((((loai_bai = 'RECIPE'::text) AND (ma_quan IS NULL) AND (ma_mon_da_dung IS NULL) AND (gia_da_tra IS NULL) AND ((trang_thai = 'DRAFT'::text) OR (ma_ct IS NOT NULL))) OR ((loai_bai = 'REVIEW'::text) AND (ma_ct IS NULL) AND ((trang_thai = 'DRAFT'::text) OR (ma_quan IS NOT NULL)))));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_tieu_de_nonblank" CHECK (((tieu_de IS NOT NULL) AND (tieu_de ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['DRAFT'::text, 'PUBLIC'::text, 'HIDDEN'::text, 'DELETED'::text])));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_trang_thai_domain" CHECK ((trang_thai = ANY ('{DRAFT,PUBLIC,HIDDEN,DELETED}'::text[])));

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "review_price_nonnegative" CHECK (((gia_da_tra >= (0)::numeric) AND (gia_da_tra < 'Infinity'::numeric)));

ALTER TABLE "public"."ban_nhap_cong_thuc" ADD CONSTRAINT "ban_nhap_cong_thuc_du_lieu_check" CHECK ((jsonb_typeof(du_lieu) = 'object'::text));

ALTER TABLE "public"."ban_nhap_cong_thuc" ADD CONSTRAINT "ban_nhap_cong_thuc_pkey" PRIMARY KEY (ma_bai);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ly_do_check" CHECK ((length(btrim(ly_do)) > 0));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ly_do_nonblank" CHECK (((ly_do IS NOT NULL) AND (ly_do ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_one_target" CHECK ((num_nonnulls(ma_bai, ma_bl) = 1));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_pkey" PRIMARY KEY (ma_bao_cao);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_resolution" CHECK ((((trang_thai = 'PENDING'::text) AND (num_nonnulls(ma_nguoi_xu_ly, thoi_diem_xu_ly, ly_do_xu_ly) = 0)) OR ((trang_thai = ANY (ARRAY['RESOLVED'::text, 'DISMISSED'::text])) AND (ma_nguoi_xu_ly IS NOT NULL) AND (thoi_diem_xu_ly IS NOT NULL) AND (ly_do_xu_ly IS NOT NULL) AND (ly_do_xu_ly ~ '[^[:space:]]'::text))));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_target_xor" CHECK (((ma_bai IS NOT NULL) <> (ma_bl IS NOT NULL)));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['PENDING'::text, 'RESOLVED'::text, 'DISMISSED'::text])));

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_trang_thai_domain" CHECK ((trang_thai = ANY ('{PENDING,RESOLVED,DISMISSED}'::text[])));

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_noi_dung_check" CHECK ((length(btrim(noi_dung)) > 0));

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_noi_dung_nonblank" CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_pkey" PRIMARY KEY (ma_bl);

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['PUBLIC'::text, 'HIDDEN'::text, 'DELETED'::text])));

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_trang_thai_domain" CHECK ((trang_thai = ANY ('{PUBLIC,HIDDEN,DELETED}'::text[])));

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "db15_comment_not_self" CHECK ((parent_id IS DISTINCT FROM ma_bl));

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "buoc_cong_thuc_noi_dung_check" CHECK ((length(btrim(noi_dung)) > 0));

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "buoc_cong_thuc_noi_dung_nonblank" CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "buoc_cong_thuc_pkey" PRIMARY KEY (ma_ct, stt);

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "buoc_cong_thuc_stt_check" CHECK ((stt > 0));

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "recipe_step_positive" CHECK ((stt > 0));

ALTER TABLE "public"."cam_xuc" ADD CONSTRAINT "cam_xuc_pkey" PRIMARY KEY (ma_nd, ma_bai);

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_pkey" PRIMARY KEY (ma_ct);

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_ten_ct_nonblank" CHECK (((ten_ct IS NOT NULL) AND (ten_ct ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_thoi_gian_phut_check" CHECK ((thoi_gian_phut > 0));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_trang_thai_thanh_phan_check" CHECK ((trang_thai_thanh_phan = ANY (ARRAY['COMPLETE'::text, 'INCOMPLETE'::text])));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_trang_thai_thanh_phan_domain" CHECK ((trang_thai_thanh_phan = ANY ('{COMPLETE,INCOMPLETE}'::text[])));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_visibility" CHECK ((trang_thai = ANY (ARRAY['ACTIVE'::text, 'HIDDEN'::text, 'DELETED'::text])));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "db15a_recipe_data_status" CHECK ((trang_thai_du_lieu = ANY (ARRAY['CHUA_RA_SOAT'::text, 'CAN_BO_SUNG'::text, 'DA_RA_SOAT'::text])));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "db15a_recipe_license_nonblank" CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "db15a_recipe_servings_positive" CHECK ((servings > 0));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "db15a_recipe_source_nonblank" CHECK (((nguon IS NULL) OR (nguon ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "db15a_recipe_source_url" CHECK (((url_nguon IS NULL) OR (url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text)));

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "recipe_time_positive" CHECK ((thoi_gian_phut > 0));


ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_pkey" PRIMARY KEY (ma_ct, ma_nl);

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_so_luong_check" CHECK ((so_luong > (0)::numeric));

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_vai_tro_nl_check" CHECK ((vai_tro_nl = ANY (ARRAY['PRIMARY'::text, 'SECONDARY'::text])));

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_vai_tro_nl_domain" CHECK ((vai_tro_nl = ANY ('{PRIMARY,SECONDARY}'::text[])));

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "discovery_ingredient_role_check" CHECK ((vai_tro_nl = ANY (ARRAY['PRIMARY'::text, 'SECONDARY'::text])));

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ingredient_quantity_positive" CHECK (((so_luong > (0)::numeric) AND (so_luong < 'Infinity'::numeric)));


ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_loai_han_che_check" CHECK ((loai_han_che = ANY (ARRAY['ALLERGY'::text, 'AVOID'::text])));

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_ma_nd_ma_nhom_key" UNIQUE (ma_nd, ma_nhom);

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_ma_nd_ma_nl_key" UNIQUE (ma_nd, ma_nl);

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_one_target" CHECK ((num_nonnulls(ma_nl, ma_nhom) = 1));

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_pkey" PRIMARY KEY (ma_han_che);

ALTER TABLE "public"."luot_chia_se" ADD CONSTRAINT "luot_chia_se_pkey" PRIMARY KEY (ma_chia_se);

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "db15a_dish_data_status" CHECK ((trang_thai_du_lieu = ANY (ARRAY['CHUA_RA_SOAT'::text, 'CAN_BO_SUNG'::text, 'DA_RA_SOAT'::text])));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "db15a_dish_license_nonblank" CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "db15a_dish_source_nonblank" CHECK (((nguon IS NULL) OR (nguon ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "db15a_dish_source_url" CHECK (((url_nguon IS NULL) OR (url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text)));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "discovery_vung_mien_check" CHECK ((vung_mien = ANY (ARRAY['BAC'::text, 'TRUNG'::text, 'NAM'::text, 'KHAC'::text])));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "mon_an_pkey" PRIMARY KEY (ma_mon);

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "mon_an_ten_mon_nonblank" CHECK (((ten_mon IS NOT NULL) AND (ten_mon ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "mon_an_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['ACTIVE'::text, 'HIDDEN'::text, 'DELETED'::text])));

ALTER TABLE "public"."mon_an" ADD CONSTRAINT "mon_an_trang_thai_domain" CHECK ((trang_thai = ANY ('{ACTIVE,HIDDEN,DELETED}'::text[])));

ALTER TABLE "public"."mon_an_tag" ADD CONSTRAINT "mon_an_tag_pkey" PRIMARY KEY (ma_mon, ma_tag);

ALTER TABLE "public"."mon_an_thuoc_tinh" ADD CONSTRAINT "mon_an_thuoc_tinh_pkey" PRIMARY KEY (ma_mon, ma_tt);

ALTER TABLE "public"."mon_yeu_thich" ADD CONSTRAINT "mon_yeu_thich_pkey" PRIMARY KEY (ma_nd, ma_mon);

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_pkey" PRIMARY KEY (ma_nd);

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_ten_hien_thi_nonblank" CHECK (((ten_hien_thi IS NOT NULL) AND (ten_hien_thi ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['ACTIVE'::text, 'LOCKED'::text])));

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_trang_thai_domain" CHECK ((trang_thai = ANY ('{ACTIVE,LOCKED}'::text[])));

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_vai_tro_check" CHECK ((vai_tro = ANY (ARRAY['USER'::text, 'ADMIN'::text])));

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_vai_tro_domain" CHECK ((vai_tro = ANY ('{USER,ADMIN}'::text[])));

ALTER TABLE "public"."nguyen_lieu" ADD CONSTRAINT "nguyen_lieu_pkey" PRIMARY KEY (ma_nl);

ALTER TABLE "public"."nguyen_lieu" ADD CONSTRAINT "nguyen_lieu_ten_nl_key" UNIQUE (ten_nl);

ALTER TABLE "public"."nguyen_lieu" ADD CONSTRAINT "nguyen_lieu_ten_nl_nonblank" CHECK (((ten_nl IS NOT NULL) AND (ten_nl ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."nguyen_lieu_dong_nghia" ADD CONSTRAINT "nguyen_lieu_dong_nghia_pkey" PRIMARY KEY (ten_khong_dau);

ALTER TABLE "public"."nguyen_lieu_dong_nghia" ADD CONSTRAINT "nguyen_lieu_dong_nghia_ten_goi_check" CHECK ((normalize_ingredient_name(ten_goi) <> ''::text));

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ADD CONSTRAINT "nguyen_lieu_nhom_di_ung_check" CHECK (((NOT chua_ro) OR (ma_nhom IS NULL)));

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ADD CONSTRAINT "nguyen_lieu_nhom_di_ung_ma_nl_ma_nhom_key" UNIQUE (ma_nl, ma_nhom);

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ADD CONSTRAINT "nguyen_lieu_nhom_di_ung_pkey" PRIMARY KEY (ma_anh_xa);

ALTER TABLE "public"."nhat_ky_kiem_duyet" ADD CONSTRAINT "nhat_ky_kiem_duyet_loai_doi_tuong_check" CHECK ((loai_doi_tuong = ANY (ARRAY['bai_dang'::text, 'binh_luan'::text, 'nguoi_dung'::text, 'bao_cao'::text])));

ALTER TABLE "public"."nhat_ky_kiem_duyet" ADD CONSTRAINT "nhat_ky_kiem_duyet_pkey" PRIMARY KEY (ma_su_kien);

ALTER TABLE "public"."nhom_di_ung" ADD CONSTRAINT "nhom_di_ung_pkey" PRIMARY KEY (ma_nhom);

ALTER TABLE "public"."nhom_di_ung" ADD CONSTRAINT "nhom_di_ung_slug_check" CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text));

ALTER TABLE "public"."nhom_di_ung" ADD CONSTRAINT "nhom_di_ung_slug_key" UNIQUE (slug);

ALTER TABLE "public"."nhom_di_ung" ADD CONSTRAINT "nhom_di_ung_ten_nhom_check" CHECK ((ten_nhom ~ '[^[:space:]]'::text));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_dia_chi_nonblank" CHECK (((dia_chi IS NOT NULL) AND (dia_chi ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_kinh_do_check" CHECK (((kinh_do >= ('-180'::integer)::numeric) AND (kinh_do <= (180)::numeric)));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_pkey" PRIMARY KEY (ma_quan);

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_ten_quan_nonblank" CHECK (((ten_quan IS NOT NULL) AND (ten_quan ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_trang_thai_check" CHECK ((trang_thai = ANY (ARRAY['ACTIVE'::text, 'HIDDEN'::text, 'DELETED'::text])));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_trang_thai_domain" CHECK ((trang_thai = ANY ('{ACTIVE,HIDDEN,DELETED}'::text[])));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_vi_do_check" CHECK (((vi_do >= ('-90'::integer)::numeric) AND (vi_do <= (90)::numeric)));

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "restaurant_coordinates" CHECK ((((vi_do >= ('-90'::integer)::numeric) AND (vi_do <= (90)::numeric)) AND ((kinh_do >= ('-180'::integer)::numeric) AND (kinh_do <= (180)::numeric))));

ALTER TABLE "public"."so_thich_nguoi_dung" ADD CONSTRAINT "so_thich_nguoi_dung_pkey" PRIMARY KEY (ma_nd, ma_tt);

ALTER TABLE "public"."tag" ADD CONSTRAINT "tag_pkey" PRIMARY KEY (ma_tag);

ALTER TABLE "public"."tag" ADD CONSTRAINT "tag_slug_check" CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text));

ALTER TABLE "public"."tag" ADD CONSTRAINT "tag_slug_key" UNIQUE (slug);

ALTER TABLE "public"."tag" ADD CONSTRAINT "tag_ten_tag_check" CHECK ((ten_tag ~ '[^[:space:]]'::text));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "attachment_order_nonnegative" CHECK ((thu_tu >= 0));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_duong_dan_storage_nonblank" CHECK (((duong_dan_storage IS NOT NULL) AND (duong_dan_storage ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_loai_tep_check" CHECK ((loai_tep = ANY (ARRAY['IMAGE'::text, 'VIDEO'::text])));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_loai_tep_domain" CHECK ((loai_tep = ANY ('{IMAGE,VIDEO}'::text[])));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_pkey" PRIMARY KEY (ma_tep);

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_thu_tu_check" CHECK ((thu_tu >= 0));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_one_target" CHECK ((num_nonnulls(ma_bai, ma_bl) = 1));

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_target_xor" CHECK (((ma_bai IS NOT NULL) <> (ma_bl IS NOT NULL)));

ALTER TABLE "public"."thuc_don" ADD CONSTRAINT "menu_price_nonnegative" CHECK (((gia_ban >= (0)::numeric) AND (gia_ban < 'Infinity'::numeric)));

ALTER TABLE "public"."thuc_don" ADD CONSTRAINT "thuc_don_gia_ban_check" CHECK ((gia_ban >= (0)::numeric));

ALTER TABLE "public"."thuc_don" ADD CONSTRAINT "thuc_don_pkey" PRIMARY KEY (ma_quan, ma_mon);

ALTER TABLE "public"."thuoc_tinh_mon" ADD CONSTRAINT "thuoc_tinh_mon_gia_tri_nonblank" CHECK (((gia_tri IS NOT NULL) AND (gia_tri ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."thuoc_tinh_mon" ADD CONSTRAINT "thuoc_tinh_mon_nhom_tt_gia_tri_key" UNIQUE (nhom_tt, gia_tri);

ALTER TABLE "public"."thuoc_tinh_mon" ADD CONSTRAINT "thuoc_tinh_mon_nhom_tt_nonblank" CHECK (((nhom_tt IS NOT NULL) AND (nhom_tt ~ '[^[:space:]]'::text)));

ALTER TABLE "public"."thuoc_tinh_mon" ADD CONSTRAINT "thuoc_tinh_mon_pkey" PRIMARY KEY (ma_tt);

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_giay_phep_check" CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)));

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_loai_noi_dung_check" CHECK ((loai_noi_dung = ANY (ARRAY['HTML'::text, 'JSON'::text])));

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_nguon_check" CHECK ((nguon ~ '[^[:space:]]'::text));

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_noi_dung_tho_check" CHECK ((noi_dung_tho ~ '[^[:space:]]'::text));

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_pkey" PRIMARY KEY (id);

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_trang_thai_xu_ly_check" CHECK ((trang_thai_xu_ly = ANY (ARRAY['CHUA_CHUAN_HOA'::text, 'DA_CHUAN_HOA'::text, 'LOI'::text])));

ALTER TABLE "app_private"."du_lieu_tho" ADD CONSTRAINT "du_lieu_tho_url_nguon_check" CHECK ((url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text));

ALTER TABLE "app_private"."ingredient_merge_audit" ADD CONSTRAINT "ingredient_merge_audit_pkey" PRIMARY KEY (old_id);

ALTER TABLE "app_private"."schema_change_archive" ADD CONSTRAINT "schema_change_archive_pkey" PRIMARY KEY (ma_luu_tru);

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_ma_ct_fkey" FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct);

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_ma_mon_da_dung_fkey" FOREIGN KEY (ma_mon_da_dung) REFERENCES mon_an(ma_mon);

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_ma_quan_fkey" FOREIGN KEY (ma_quan) REFERENCES quan_an(ma_quan);

ALTER TABLE "public"."bai_dang" ADD CONSTRAINT "bai_dang_ma_tac_gia_fkey" FOREIGN KEY (ma_tac_gia) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."ban_nhap_cong_thuc" ADD CONSTRAINT "ban_nhap_cong_thuc_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ma_bl_fkey" FOREIGN KEY (ma_bl) REFERENCES binh_luan(ma_bl);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ma_nguoi_bao_cao_fkey" FOREIGN KEY (ma_nguoi_bao_cao) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."bao_cao" ADD CONSTRAINT "bao_cao_ma_nguoi_xu_ly_fkey" FOREIGN KEY (ma_nguoi_xu_ly) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_ma_tac_gia_fkey" FOREIGN KEY (ma_tac_gia) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."binh_luan" ADD CONSTRAINT "binh_luan_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES binh_luan(ma_bl);

ALTER TABLE "public"."buoc_cong_thuc" ADD CONSTRAINT "buoc_cong_thuc_ma_ct_fkey" FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct) ON DELETE CASCADE;

ALTER TABLE "public"."cam_xuc" ADD CONSTRAINT "cam_xuc_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."cam_xuc" ADD CONSTRAINT "cam_xuc_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd) ON DELETE CASCADE;

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_ma_mon_fkey" FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon);

ALTER TABLE "public"."cong_thuc" ADD CONSTRAINT "cong_thuc_ma_nguoi_tao_fkey" FOREIGN KEY (ma_nguoi_tao) REFERENCES nguoi_dung(ma_nd) ON DELETE SET NULL;

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_ma_ct_fkey" FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct) ON DELETE CASCADE;

ALTER TABLE "public"."ct_nguyen_lieu" ADD CONSTRAINT "ct_nguyen_lieu_ma_nl_fkey" FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl);

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_ma_nhom_fkey" FOREIGN KEY (ma_nhom) REFERENCES nhom_di_ung(ma_nhom);

ALTER TABLE "public"."han_che_an_uong" ADD CONSTRAINT "han_che_an_uong_ma_nl_fkey" FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl);

ALTER TABLE "public"."luot_chia_se" ADD CONSTRAINT "luot_chia_se_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."luot_chia_se" ADD CONSTRAINT "luot_chia_se_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."mon_an_tag" ADD CONSTRAINT "mon_an_tag_ma_mon_fkey" FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon) ON DELETE CASCADE;

ALTER TABLE "public"."mon_an_tag" ADD CONSTRAINT "mon_an_tag_ma_tag_fkey" FOREIGN KEY (ma_tag) REFERENCES tag(ma_tag) ON DELETE CASCADE;

ALTER TABLE "public"."mon_an_thuoc_tinh" ADD CONSTRAINT "mon_an_thuoc_tinh_ma_mon_fkey" FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon);

ALTER TABLE "public"."mon_an_thuoc_tinh" ADD CONSTRAINT "mon_an_thuoc_tinh_ma_tt_fkey" FOREIGN KEY (ma_tt) REFERENCES thuoc_tinh_mon(ma_tt);

ALTER TABLE "public"."mon_yeu_thich" ADD CONSTRAINT "mon_yeu_thich_ma_mon_fkey" FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon);

ALTER TABLE "public"."mon_yeu_thich" ADD CONSTRAINT "mon_yeu_thich_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd) ON DELETE CASCADE;

ALTER TABLE "public"."nguoi_dung" ADD CONSTRAINT "nguoi_dung_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."nguyen_lieu_dong_nghia" ADD CONSTRAINT "nguyen_lieu_dong_nghia_ma_nl_fkey" FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl) ON DELETE CASCADE;

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ADD CONSTRAINT "nguyen_lieu_nhom_di_ung_ma_nhom_fkey" FOREIGN KEY (ma_nhom) REFERENCES nhom_di_ung(ma_nhom);

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ADD CONSTRAINT "nguyen_lieu_nhom_di_ung_ma_nl_fkey" FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl) ON DELETE CASCADE;

ALTER TABLE "public"."nhat_ky_kiem_duyet" ADD CONSTRAINT "nhat_ky_kiem_duyet_ma_nguoi_thuc_hien_fkey" FOREIGN KEY (ma_nguoi_thuc_hien) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."quan_an" ADD CONSTRAINT "quan_an_ma_chu_so_huu_fkey" FOREIGN KEY (ma_chu_so_huu) REFERENCES nguoi_dung(ma_nd);

ALTER TABLE "public"."so_thich_nguoi_dung" ADD CONSTRAINT "so_thich_nguoi_dung_ma_nd_fkey" FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd) ON DELETE CASCADE;

ALTER TABLE "public"."so_thich_nguoi_dung" ADD CONSTRAINT "so_thich_nguoi_dung_ma_tt_fkey" FOREIGN KEY (ma_tt) REFERENCES thuoc_tinh_mon(ma_tt);

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_ma_bai_fkey" FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai);

ALTER TABLE "public"."tep_dinh_kem" ADD CONSTRAINT "tep_dinh_kem_ma_bl_fkey" FOREIGN KEY (ma_bl) REFERENCES binh_luan(ma_bl);

ALTER TABLE "public"."thuc_don" ADD CONSTRAINT "thuc_don_ma_mon_fkey" FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon);

ALTER TABLE "public"."thuc_don" ADD CONSTRAINT "thuc_don_ma_quan_fkey" FOREIGN KEY (ma_quan) REFERENCES quan_an(ma_quan);

CREATE INDEX bai_dang_public_idx ON public.bai_dang USING btree (tao_luc DESC) WHERE (trang_thai = 'PUBLIC'::text);

CREATE INDEX bai_dang_public_recent ON public.bai_dang USING btree (tao_luc DESC) WHERE (trang_thai = 'PUBLIC'::text);

CREATE UNIQUE INDEX bao_cao_once_comment ON public.bao_cao USING btree (ma_nguoi_bao_cao, ma_bl) WHERE (ma_bl IS NOT NULL);

CREATE UNIQUE INDEX bao_cao_once_post ON public.bao_cao USING btree (ma_nguoi_bao_cao, ma_bai) WHERE (ma_bai IS NOT NULL);

CREATE INDEX binh_luan_bai_idx ON public.binh_luan USING btree (ma_bai);

CREATE INDEX binh_luan_post ON public.binh_luan USING btree (ma_bai);

CREATE INDEX comment_thread ON public.binh_luan USING btree (ma_bai, parent_id, tao_luc, ma_bl);

CREATE INDEX cong_thuc_dish ON public.cong_thuc USING btree (ma_mon);

CREATE INDEX cong_thuc_mon_idx ON public.cong_thuc USING btree (ma_mon);

CREATE INDEX matching_active_recipe ON public.cong_thuc USING btree (ma_mon, ma_ct) WHERE (trang_thai = 'ACTIVE'::text);

CREATE INDEX ct_nguyen_lieu_ingredient ON public.ct_nguyen_lieu USING btree (ma_nl, ma_ct);

CREATE INDEX han_che_an_uong_group ON public.han_che_an_uong USING btree (ma_nhom, ma_nd) WHERE (ma_nhom IS NOT NULL);

CREATE INDEX han_che_an_uong_ingredient ON public.han_che_an_uong USING btree (ma_nl, ma_nd) WHERE (ma_nl IS NOT NULL);

CREATE INDEX shares_by_post ON public.luot_chia_se USING btree (ma_bai, tao_luc);

CREATE INDEX shares_by_user ON public.luot_chia_se USING btree (ma_nd, tao_luc);

CREATE INDEX mon_an_by_vung_mien ON public.mon_an USING btree (vung_mien, ma_mon) WHERE (trang_thai = 'ACTIVE'::text);

CREATE INDEX mon_an_tag_by_tag ON public.mon_an_tag USING btree (ma_tag, ma_mon);

CREATE INDEX matching_pantry ON public.nguyen_lieu USING btree (ma_nl) WHERE la_gia_vi_co_ban;

CREATE UNIQUE INDEX nguyen_lieu_normalized_unique ON public.nguyen_lieu USING btree (lower(btrim(ten_nl)));

CREATE UNIQUE INDEX nguyen_lieu_unaccent_unique ON public.nguyen_lieu USING btree (ten_khong_dau);

CREATE INDEX ingredient_alias_prefix ON public.nguyen_lieu_dong_nghia USING btree (ten_khong_dau text_pattern_ops);

CREATE INDEX ingredient_alias_target ON public.nguyen_lieu_dong_nghia USING btree (ma_nl);

CREATE INDEX allergy_group_ingredients ON public.nguyen_lieu_nhom_di_ung USING btree (ma_nhom, ma_nl);

CREATE UNIQUE INDEX allergy_one_classification_marker ON public.nguyen_lieu_nhom_di_ung USING btree (ma_nl) WHERE (ma_nhom IS NULL);

CREATE UNIQUE INDEX quan_an_exact_unique ON public.quan_an USING btree (lower(btrim(ten_quan)), vi_do, kinh_do) WHERE (trang_thai <> 'DELETED'::text);

CREATE INDEX thuc_don_dish_price ON public.thuc_don USING btree (ma_mon, gia_ban);

CREATE INDEX thuc_don_mon_idx ON public.thuc_don USING btree (ma_mon);

CREATE UNIQUE INDEX thuoc_tinh_normalized_unique ON public.thuoc_tinh_mon USING btree (lower(btrim(nhom_tt)), lower(btrim(gia_tri)));

CREATE INDEX du_lieu_tho_processing_queue ON app_private.du_lieu_tho USING btree (trang_thai_xu_ly, ngay_thu_thap, id);

CREATE TRIGGER audit_state_change AFTER UPDATE ON public.bai_dang FOR EACH ROW EXECUTE FUNCTION app_private.audit_state_change();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.bai_dang FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE TRIGGER stamp_edit BEFORE UPDATE ON public.bai_dang FOR EACH ROW EXECUTE FUNCTION app_private.stamp_edit();

CREATE TRIGGER guard_community_payload BEFORE INSERT OR UPDATE ON public.ban_nhap_cong_thuc FOR EACH ROW EXECUTE FUNCTION app_private.guard_community_payload();

CREATE TRIGGER stamp_edit BEFORE UPDATE ON public.ban_nhap_cong_thuc FOR EACH ROW EXECUTE FUNCTION app_private.stamp_edit();

CREATE TRIGGER audit_state_change AFTER UPDATE ON public.bao_cao FOR EACH ROW EXECUTE FUNCTION app_private.audit_state_change();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.bao_cao FOR EACH ROW EXECUTE FUNCTION app_private.guard_report_write();

CREATE TRIGGER retain_reports_truncate BEFORE TRUNCATE ON public.bao_cao FOR EACH STATEMENT EXECUTE FUNCTION app_private.guard_report_write();

CREATE TRIGGER validate_relations BEFORE INSERT OR UPDATE ON public.bao_cao FOR EACH ROW EXECUTE FUNCTION app_private.validate_relations();

CREATE TRIGGER audit_state_change AFTER UPDATE ON public.binh_luan FOR EACH ROW EXECUTE FUNCTION app_private.audit_state_change();

CREATE TRIGGER guard_comment_parent BEFORE INSERT OR UPDATE ON public.binh_luan FOR EACH ROW EXECUTE FUNCTION app_private.guard_comment_parent();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.binh_luan FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE TRIGGER stamp_edit BEFORE UPDATE ON public.binh_luan FOR EACH ROW EXECUTE FUNCTION app_private.stamp_edit();

CREATE TRIGGER validate_relations BEFORE INSERT OR UPDATE ON public.binh_luan FOR EACH ROW EXECUTE FUNCTION app_private.validate_relations();

CREATE TRIGGER lock_recipe BEFORE INSERT OR DELETE OR UPDATE ON public.buoc_cong_thuc FOR EACH ROW EXECUTE FUNCTION app_private.lock_recipe();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.cam_xuc FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE TRIGGER validate_relations BEFORE INSERT OR UPDATE ON public.cam_xuc FOR EACH ROW EXECUTE FUNCTION app_private.validate_relations();

CREATE TRIGGER guard_v2_provenance BEFORE INSERT OR UPDATE ON public.cong_thuc FOR EACH ROW EXECUTE FUNCTION app_private.guard_v2_provenance();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.cong_thuc FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE CONSTRAINT TRIGGER refresh_ingredient_completeness AFTER INSERT OR UPDATE ON public.cong_thuc DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app_private.refresh_ingredient_completeness();

CREATE TRIGGER lock_recipe BEFORE INSERT OR DELETE OR UPDATE ON public.ct_nguyen_lieu FOR EACH ROW EXECUTE FUNCTION app_private.lock_recipe();

CREATE CONSTRAINT TRIGGER refresh_ingredient_completeness AFTER INSERT OR DELETE OR UPDATE ON public.ct_nguyen_lieu DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app_private.refresh_ingredient_completeness();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.han_che_an_uong FOR EACH ROW EXECUTE FUNCTION app_private.guard_dietary_restriction();

CREATE TRIGGER guard_community_payload BEFORE INSERT ON public.luot_chia_se FOR EACH ROW EXECUTE FUNCTION app_private.guard_community_payload();

CREATE TRIGGER guard_v2_provenance BEFORE INSERT OR UPDATE ON public.mon_an FOR EACH ROW EXECUTE FUNCTION app_private.guard_v2_provenance();

CREATE TRIGGER audit_state_change AFTER UPDATE ON public.nguoi_dung FOR EACH ROW EXECUTE FUNCTION app_private.audit_state_change();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.nguoi_dung FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE TRIGGER initialize_allergy_marker AFTER INSERT ON public.nguyen_lieu FOR EACH ROW EXECUTE FUNCTION app_private.initialize_allergy_marker();

CREATE TRIGGER register_ingredient_name AFTER INSERT OR UPDATE OF ten_nl ON public.nguyen_lieu FOR EACH ROW EXECUTE FUNCTION app_private.register_ingredient_name();

CREATE TRIGGER protect_ingredient_name BEFORE DELETE OR UPDATE ON public.nguyen_lieu_dong_nghia FOR EACH ROW EXECUTE FUNCTION app_private.protect_ingredient_name();

CREATE TRIGGER retain_moderation_history BEFORE DELETE OR UPDATE ON public.nhat_ky_kiem_duyet FOR EACH ROW EXECUTE FUNCTION app_private.retain_moderation_history();

CREATE TRIGGER retain_moderation_history_truncate BEFORE TRUNCATE ON public.nhat_ky_kiem_duyet FOR EACH STATEMENT EXECUTE FUNCTION app_private.retain_moderation_history();

CREATE TRIGGER guard_write BEFORE INSERT OR DELETE OR UPDATE ON public.quan_an FOR EACH ROW EXECUTE FUNCTION app_private.guard_write();

CREATE TRIGGER stamp_edit BEFORE UPDATE ON public.thuc_don FOR EACH ROW EXECUTE FUNCTION app_private.stamp_edit();

ALTER TABLE "app_private"."du_lieu_tho" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "app_private"."du_lieu_tho" FORCE ROW LEVEL SECURITY;

ALTER TABLE "app_private"."ingredient_merge_audit" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "app_private"."schema_change_archive" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."bai_dang" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."ban_nhap_cong_thuc" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."bao_cao" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."binh_luan" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."buoc_cong_thuc" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."cam_xuc" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."cong_thuc" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."ct_nguyen_lieu" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."han_che_an_uong" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."luot_chia_se" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."mon_an" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."mon_an_tag" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."mon_an_thuoc_tinh" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."mon_yeu_thich" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nguoi_dung" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nguyen_lieu" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nguyen_lieu_dong_nghia" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nguyen_lieu_nhom_di_ung" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nhat_ky_kiem_duyet" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."nhom_di_ung" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."quan_an" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."so_thich_nguoi_dung" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."tag" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."tep_dinh_kem" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."thuc_don" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."thuoc_tinh_mon" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "requirements_allow_delete" ON "public"."bai_dang" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."bai_dang" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."bai_dang" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'PUBLIC'::text) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."bai_dang" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."bai_dang" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."bai_dang" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."bai_dang" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'PUBLIC'::text) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."bai_dang" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "db15_draft_allow" ON "public"."ban_nhap_cong_thuc" AS PERMISSIVE FOR ALL TO authenticated USING ((app_private.active_user() AND app_private.owns_post(ma_bai))) WITH CHECK ((app_private.active_user() AND app_private.owns_post(ma_bai)));

CREATE POLICY "db15_draft_limit" ON "public"."ban_nhap_cong_thuc" AS RESTRICTIVE FOR ALL TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_post(ma_bai))) WITH CHECK ((app_private.active_user() AND app_private.owns_post(ma_bai)));

CREATE POLICY "db17_allow_delete" ON "public"."bao_cao" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_allow_insert" ON "public"."bao_cao" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid()) AND (trang_thai = 'PENDING'::text) AND (an_luc IS NULL)));

CREATE POLICY "db17_allow_select" ON "public"."bao_cao" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((app_private.is_admin() OR (app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid()) AND (an_luc IS NULL))));

CREATE POLICY "db17_allow_update" ON "public"."bao_cao" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "db17_limit_delete" ON "public"."bao_cao" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_limit_insert" ON "public"."bao_cao" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid()) AND (trang_thai = 'PENDING'::text) AND (an_luc IS NULL)));

CREATE POLICY "db17_limit_select" ON "public"."bao_cao" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.is_admin() OR (app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid()) AND (an_luc IS NULL))));

CREATE POLICY "db17_limit_update" ON "public"."bao_cao" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "requirements_allow_delete" ON "public"."bao_cao" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."bao_cao" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."bao_cao" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."bao_cao" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."bao_cao" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."bao_cao" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."bao_cao" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((app_private.active_user() AND (ma_nguoi_bao_cao = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."bao_cao" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nguoi_bao_cao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "db17_allow_delete" ON "public"."binh_luan" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_allow_insert" ON "public"."binh_luan" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_tac_gia = auth.uid()) AND (trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)));

CREATE POLICY "db17_allow_select" ON "public"."binh_luan" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((((trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "db17_allow_update" ON "public"."binh_luan" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "db17_limit_delete" ON "public"."binh_luan" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_limit_insert" ON "public"."binh_luan" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_tac_gia = auth.uid()) AND (trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)));

CREATE POLICY "db17_limit_select" ON "public"."binh_luan" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((((trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "db17_limit_update" ON "public"."binh_luan" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_delete" ON "public"."binh_luan" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."binh_luan" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."binh_luan" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((((trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."binh_luan" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."binh_luan" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."binh_luan" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."binh_luan" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((((trang_thai = 'PUBLIC'::text) AND app_private.public_post(ma_bai)) OR (app_private.active_user() AND (ma_tac_gia = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."binh_luan" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_tac_gia = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_delete" ON "public"."buoc_cong_thuc" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_insert" ON "public"."buoc_cong_thuc" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."buoc_cong_thuc" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM cong_thuc c
  WHERE (c.ma_ct = buoc_cong_thuc.ma_ct))));

CREATE POLICY "requirements_allow_update" ON "public"."buoc_cong_thuc" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."buoc_cong_thuc" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_insert" ON "public"."buoc_cong_thuc" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."buoc_cong_thuc" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM cong_thuc c
  WHERE (c.ma_ct = buoc_cong_thuc.ma_ct))));

CREATE POLICY "requirements_limit_update" ON "public"."buoc_cong_thuc" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "db17_allow_delete" ON "public"."cam_xuc" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "db17_allow_insert" ON "public"."cam_xuc" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "db17_allow_select" ON "public"."cam_xuc" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((app_private.public_post(ma_bai) OR (app_private.active_user() AND (ma_nd = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "db17_allow_update" ON "public"."cam_xuc" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "db17_limit_delete" ON "public"."cam_xuc" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "db17_limit_insert" ON "public"."cam_xuc" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "db17_limit_select" ON "public"."cam_xuc" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.public_post(ma_bai) OR (app_private.active_user() AND (ma_nd = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "db17_limit_update" ON "public"."cam_xuc" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "requirements_allow_delete" ON "public"."cam_xuc" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_allow_insert" ON "public"."cam_xuc" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai))));

CREATE POLICY "requirements_allow_select" ON "public"."cam_xuc" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((app_private.public_post(ma_bai) OR (app_private.active_user() AND (ma_nd = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."cam_xuc" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai)))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai))));

CREATE POLICY "requirements_limit_delete" ON "public"."cam_xuc" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_limit_insert" ON "public"."cam_xuc" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai))));

CREATE POLICY "requirements_limit_select" ON "public"."cam_xuc" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.public_post(ma_bai) OR (app_private.active_user() AND (ma_nd = auth.uid())) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."cam_xuc" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai)))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND app_private.public_post(ma_bai))));

CREATE POLICY "requirements_allow_delete" ON "public"."cong_thuc" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."cong_thuc" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."cong_thuc" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.owns_recipe(ma_ct) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."cong_thuc" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."cong_thuc" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."cong_thuc" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."cong_thuc" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.owns_recipe(ma_ct) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."cong_thuc" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nguoi_tao = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_delete" ON "public"."ct_nguyen_lieu" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_insert" ON "public"."ct_nguyen_lieu" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."ct_nguyen_lieu" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM cong_thuc c
  WHERE (c.ma_ct = ct_nguyen_lieu.ma_ct))));

CREATE POLICY "requirements_allow_update" ON "public"."ct_nguyen_lieu" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."ct_nguyen_lieu" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_insert" ON "public"."ct_nguyen_lieu" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."ct_nguyen_lieu" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM cong_thuc c
  WHERE (c.ma_ct = ct_nguyen_lieu.ma_ct))));

CREATE POLICY "requirements_limit_update" ON "public"."ct_nguyen_lieu" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND (app_private.owns_recipe(ma_ct) OR app_private.is_admin())));

CREATE POLICY "diet_allow_delete" ON "public"."han_che_an_uong" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_allow_insert" ON "public"."han_che_an_uong" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_allow_select" ON "public"."han_che_an_uong" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_allow_update" ON "public"."han_che_an_uong" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_limit_delete" ON "public"."han_che_an_uong" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_limit_insert" ON "public"."han_che_an_uong" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_limit_select" ON "public"."han_che_an_uong" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "diet_limit_update" ON "public"."han_che_an_uong" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "db15_share_read_allow" ON "public"."luot_chia_se" AS PERMISSIVE FOR SELECT TO authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "db15_share_read_limit" ON "public"."luot_chia_se" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "db15_share_write_allow" ON "public"."luot_chia_se" AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "db15_share_write_limit" ON "public"."luot_chia_se" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid()) AND app_private.public_post(ma_bai)));

CREATE POLICY "requirements_allow_delete" ON "public"."mon_an" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_insert" ON "public"."mon_an" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_select" ON "public"."mon_an" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."mon_an" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_delete" ON "public"."mon_an" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_insert" ON "public"."mon_an" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_select" ON "public"."mon_an" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."mon_an" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_allow_delete" ON "public"."mon_an_tag" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_allow_insert" ON "public"."mon_an_tag" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_allow_select" ON "public"."mon_an_tag" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((app_private.is_admin() OR (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_an_tag.ma_mon) AND (m.trang_thai = 'ACTIVE'::text))))));

CREATE POLICY "discovery_allow_update" ON "public"."mon_an_tag" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_delete" ON "public"."mon_an_tag" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_insert" ON "public"."mon_an_tag" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_select" ON "public"."mon_an_tag" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((app_private.is_admin() OR (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_an_tag.ma_mon) AND (m.trang_thai = 'ACTIVE'::text))))));

CREATE POLICY "discovery_limit_update" ON "public"."mon_an_tag" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_delete" ON "public"."mon_an_thuoc_tinh" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_insert" ON "public"."mon_an_thuoc_tinh" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_select" ON "public"."mon_an_thuoc_tinh" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_allow_update" ON "public"."mon_an_thuoc_tinh" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_delete" ON "public"."mon_an_thuoc_tinh" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_insert" ON "public"."mon_an_thuoc_tinh" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_select" ON "public"."mon_an_thuoc_tinh" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_limit_update" ON "public"."mon_an_thuoc_tinh" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_delete" ON "public"."mon_yeu_thich" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_allow_insert" ON "public"."mon_yeu_thich" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text)))))));

CREATE POLICY "requirements_allow_select" ON "public"."mon_yeu_thich" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((ma_nd = auth.uid()));

CREATE POLICY "requirements_allow_update" ON "public"."mon_yeu_thich" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text))))))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text)))))));

CREATE POLICY "requirements_limit_delete" ON "public"."mon_yeu_thich" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_limit_insert" ON "public"."mon_yeu_thich" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text)))))));

CREATE POLICY "requirements_limit_select" ON "public"."mon_yeu_thich" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((ma_nd = auth.uid()));

CREATE POLICY "requirements_limit_update" ON "public"."mon_yeu_thich" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text))))))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) AND (EXISTS ( SELECT 1
   FROM mon_an m
  WHERE ((m.ma_mon = mon_yeu_thich.ma_mon) AND (m.trang_thai = 'ACTIVE'::text)))))));

CREATE POLICY "requirements_allow_delete" ON "public"."nguoi_dung" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."nguoi_dung" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_select" ON "public"."nguoi_dung" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((ma_nd = auth.uid()) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."nguoi_dung" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_delete" ON "public"."nguoi_dung" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."nguoi_dung" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_limit_select" ON "public"."nguoi_dung" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((ma_nd = auth.uid()) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."nguoi_dung" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin()))) WITH CHECK ((app_private.active_user() AND ((ma_nd = auth.uid()) OR app_private.is_admin())));

CREATE POLICY "requirements_allow_delete" ON "public"."nguyen_lieu" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_insert" ON "public"."nguyen_lieu" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_select" ON "public"."nguyen_lieu" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_allow_update" ON "public"."nguyen_lieu" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_delete" ON "public"."nguyen_lieu" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_insert" ON "public"."nguyen_lieu" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_select" ON "public"."nguyen_lieu" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_limit_update" ON "public"."nguyen_lieu" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "dictionary_allow_delete" ON "public"."nguyen_lieu_dong_nghia" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "dictionary_allow_insert" ON "public"."nguyen_lieu_dong_nghia" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "dictionary_allow_select" ON "public"."nguyen_lieu_dong_nghia" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "dictionary_allow_update" ON "public"."nguyen_lieu_dong_nghia" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "dictionary_limit_delete" ON "public"."nguyen_lieu_dong_nghia" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "dictionary_limit_insert" ON "public"."nguyen_lieu_dong_nghia" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "dictionary_limit_select" ON "public"."nguyen_lieu_dong_nghia" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "dictionary_limit_update" ON "public"."nguyen_lieu_dong_nghia" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_allow_delete" ON "public"."nguyen_lieu_nhom_di_ung" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db15_allow_insert" ON "public"."nguyen_lieu_nhom_di_ung" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_allow_select" ON "public"."nguyen_lieu_nhom_di_ung" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "db15_allow_update" ON "public"."nguyen_lieu_nhom_di_ung" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_limit_delete" ON "public"."nguyen_lieu_nhom_di_ung" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db15_limit_insert" ON "public"."nguyen_lieu_nhom_di_ung" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_limit_select" ON "public"."nguyen_lieu_nhom_di_ung" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "db15_limit_update" ON "public"."nguyen_lieu_nhom_di_ung" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_audit_read_limit" ON "public"."nhat_ky_kiem_duyet" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db17_allow_delete" ON "public"."nhat_ky_kiem_duyet" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_allow_insert" ON "public"."nhat_ky_kiem_duyet" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK (false);

CREATE POLICY "db17_allow_select" ON "public"."nhat_ky_kiem_duyet" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db17_allow_update" ON "public"."nhat_ky_kiem_duyet" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING (false) WITH CHECK (false);

CREATE POLICY "db17_limit_delete" ON "public"."nhat_ky_kiem_duyet" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (false);

CREATE POLICY "db17_limit_insert" ON "public"."nhat_ky_kiem_duyet" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK (false);

CREATE POLICY "db17_limit_select" ON "public"."nhat_ky_kiem_duyet" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db17_limit_update" ON "public"."nhat_ky_kiem_duyet" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING (false) WITH CHECK (false);

CREATE POLICY "moderation_admin_read" ON "public"."nhat_ky_kiem_duyet" AS PERMISSIVE FOR SELECT TO authenticated USING (app_private.is_admin());

CREATE POLICY "db15_allow_delete" ON "public"."nhom_di_ung" AS PERMISSIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db15_allow_insert" ON "public"."nhom_di_ung" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_allow_select" ON "public"."nhom_di_ung" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "db15_allow_update" ON "public"."nhom_di_ung" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_limit_delete" ON "public"."nhom_di_ung" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING (app_private.is_admin());

CREATE POLICY "db15_limit_insert" ON "public"."nhom_di_ung" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK (app_private.is_admin());

CREATE POLICY "db15_limit_select" ON "public"."nhom_di_ung" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "db15_limit_update" ON "public"."nhom_di_ung" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "requirements_allow_delete" ON "public"."quan_an" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_allow_insert" ON "public"."quan_an" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_chu_so_huu = auth.uid())));

CREATE POLICY "requirements_allow_select" ON "public"."quan_an" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.owns_restaurant(ma_quan) OR app_private.is_admin()));

CREATE POLICY "requirements_allow_update" ON "public"."quan_an" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_chu_so_huu = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_chu_so_huu = auth.uid())));

CREATE POLICY "requirements_limit_delete" ON "public"."quan_an" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND false));

CREATE POLICY "requirements_limit_insert" ON "public"."quan_an" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_chu_so_huu = auth.uid())));

CREATE POLICY "requirements_limit_select" ON "public"."quan_an" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (((trang_thai = 'ACTIVE'::text) OR app_private.owns_restaurant(ma_quan) OR app_private.is_admin()));

CREATE POLICY "requirements_limit_update" ON "public"."quan_an" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_chu_so_huu = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_chu_so_huu = auth.uid())));

CREATE POLICY "requirements_allow_delete" ON "public"."so_thich_nguoi_dung" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_allow_insert" ON "public"."so_thich_nguoi_dung" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_allow_select" ON "public"."so_thich_nguoi_dung" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((ma_nd = auth.uid()));

CREATE POLICY "requirements_allow_update" ON "public"."so_thich_nguoi_dung" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_limit_delete" ON "public"."so_thich_nguoi_dung" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_limit_insert" ON "public"."so_thich_nguoi_dung" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "requirements_limit_select" ON "public"."so_thich_nguoi_dung" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((ma_nd = auth.uid()));

CREATE POLICY "requirements_limit_update" ON "public"."so_thich_nguoi_dung" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND (ma_nd = auth.uid()))) WITH CHECK ((app_private.active_user() AND (ma_nd = auth.uid())));

CREATE POLICY "discovery_allow_delete" ON "public"."tag" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_allow_insert" ON "public"."tag" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_allow_select" ON "public"."tag" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "discovery_allow_update" ON "public"."tag" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_delete" ON "public"."tag" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_insert" ON "public"."tag" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "discovery_limit_select" ON "public"."tag" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "discovery_limit_update" ON "public"."tag" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_delete" ON "public"."tep_dinh_kem" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_allow_insert" ON "public"."tep_dinh_kem" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_allow_select" ON "public"."tep_dinh_kem" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (app_private.read_attachment(ma_bai, ma_bl));

CREATE POLICY "requirements_allow_update" ON "public"."tep_dinh_kem" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl))) WITH CHECK ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_limit_delete" ON "public"."tep_dinh_kem" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_limit_insert" ON "public"."tep_dinh_kem" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_limit_select" ON "public"."tep_dinh_kem" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (app_private.read_attachment(ma_bai, ma_bl));

CREATE POLICY "requirements_limit_update" ON "public"."tep_dinh_kem" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl))) WITH CHECK ((app_private.active_user() AND app_private.owns_attachment(ma_bai, ma_bl)));

CREATE POLICY "requirements_allow_delete" ON "public"."thuc_don" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_allow_insert" ON "public"."thuc_don" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_allow_select" ON "public"."thuc_don" AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM quan_an q
  WHERE (q.ma_quan = thuc_don.ma_quan))));

CREATE POLICY "requirements_allow_update" ON "public"."thuc_don" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_restaurant(ma_quan))) WITH CHECK ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_limit_delete" ON "public"."thuc_don" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_limit_insert" ON "public"."thuc_don" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_limit_select" ON "public"."thuc_don" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((EXISTS ( SELECT 1
   FROM quan_an q
  WHERE (q.ma_quan = thuc_don.ma_quan))));

CREATE POLICY "requirements_limit_update" ON "public"."thuc_don" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.owns_restaurant(ma_quan))) WITH CHECK ((app_private.active_user() AND app_private.owns_restaurant(ma_quan)));

CREATE POLICY "requirements_allow_delete" ON "public"."thuoc_tinh_mon" AS PERMISSIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_insert" ON "public"."thuoc_tinh_mon" AS PERMISSIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_allow_select" ON "public"."thuoc_tinh_mon" AS PERMISSIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_allow_update" ON "public"."thuoc_tinh_mon" AS PERMISSIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_delete" ON "public"."thuoc_tinh_mon" AS RESTRICTIVE FOR DELETE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_insert" ON "public"."thuoc_tinh_mon" AS RESTRICTIVE FOR INSERT TO anon,authenticated WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "requirements_limit_select" ON "public"."thuoc_tinh_mon" AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (true);

CREATE POLICY "requirements_limit_update" ON "public"."thuoc_tinh_mon" AS RESTRICTIVE FOR UPDATE TO anon,authenticated USING ((app_private.active_user() AND app_private.is_admin())) WITH CHECK ((app_private.active_user() AND app_private.is_admin()));

CREATE POLICY "raw_data_admin_allow" ON "app_private"."du_lieu_tho" AS PERMISSIVE FOR ALL TO authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

CREATE POLICY "raw_data_admin_limit" ON "app_private"."du_lieu_tho" AS RESTRICTIVE FOR ALL TO anon,authenticated USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

GRANT USAGE ON SCHEMA public, app_private, extensions TO anon, authenticated, service_role;

-- Supabase local defaults grant broad table/sequence privileges. Match hosted ACLs explicitly.
REVOKE ALL ON ALL TABLES IN SCHEMA public, app_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public, app_private FROM PUBLIC, anon, authenticated, service_role;

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."bai_dang" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bai_dang" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."bai_dang" TO "service_role";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."ban_nhap_cong_thuc" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ban_nhap_cong_thuc" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ban_nhap_cong_thuc" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER ON TABLE "public"."bao_cao" TO "anon";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE "public"."bao_cao" TO "authenticated";

GRANT REFERENCES, TRIGGER ON TABLE "public"."bao_cao" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."binh_luan" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."binh_luan" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."binh_luan" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."buoc_cong_thuc" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."buoc_cong_thuc" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."buoc_cong_thuc" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."cam_xuc" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."cam_xuc" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."cam_xuc" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."cong_thuc" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."cong_thuc" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."cong_thuc" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."ct_nguyen_lieu" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ct_nguyen_lieu" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."ct_nguyen_lieu" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."han_che_an_uong" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."han_che_an_uong" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."han_che_an_uong" TO "service_role";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."luot_chia_se" TO "anon";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."luot_chia_se" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."luot_chia_se" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."mon_an" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_an" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_an" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."mon_an_tag" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_an_tag" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_an_tag" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."mon_an_thuoc_tinh" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_an_thuoc_tinh" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."mon_an_thuoc_tinh" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."mon_yeu_thich" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."mon_yeu_thich" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."mon_yeu_thich" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nguoi_dung" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguoi_dung" TO "authenticated";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nguoi_dung" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nguyen_lieu" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu" TO "authenticated";

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nguyen_lieu_dong_nghia" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu_dong_nghia" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu_dong_nghia" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nguyen_lieu_nhom_di_ung" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu_nhom_di_ung" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nguyen_lieu_nhom_di_ung" TO "service_role";

GRANT REFERENCES, TRIGGER ON TABLE "public"."nhat_ky_kiem_duyet" TO "anon";

GRANT REFERENCES, SELECT, TRIGGER ON TABLE "public"."nhat_ky_kiem_duyet" TO "authenticated";

GRANT REFERENCES, TRIGGER ON TABLE "public"."nhat_ky_kiem_duyet" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."nhom_di_ung" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nhom_di_ung" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."nhom_di_ung" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."quan_an" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."quan_an" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."quan_an" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."so_thich_nguoi_dung" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."so_thich_nguoi_dung" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."so_thich_nguoi_dung" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."tag" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tag" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tag" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."tep_dinh_kem" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tep_dinh_kem" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."tep_dinh_kem" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."thong_tin_cong_thuc" TO "anon";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."thong_tin_cong_thuc" TO "authenticated";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."thong_tin_cong_thuc" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."thuc_don" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."thuc_don" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."thuc_don" TO "service_role";

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."thuoc_tinh_mon" TO "anon";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."thuoc_tinh_mon" TO "authenticated";

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."thuoc_tinh_mon" TO "service_role";

GRANT INSERT, SELECT, UPDATE ON TABLE "app_private"."du_lieu_tho" TO "authenticated";

GRANT INSERT, SELECT, UPDATE ON TABLE "app_private"."du_lieu_tho" TO "service_role";

REVOKE ALL ON FUNCTION app_private.active_user() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.active_user() TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.active_user() TO anon;

GRANT EXECUTE ON FUNCTION app_private.active_user() TO authenticated;

REVOKE ALL ON FUNCTION app_private.audit_state_change() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_comment_parent() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_community_payload() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_dietary_restriction() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_report_write() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_v2_provenance() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.guard_write() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.initialize_allergy_marker() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.is_admin() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.is_admin() TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.is_admin() TO anon;

GRANT EXECUTE ON FUNCTION app_private.is_admin() TO authenticated;

REVOKE ALL ON FUNCTION app_private.lock_recipe() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.lock_recipe() TO anon;

GRANT EXECUTE ON FUNCTION app_private.lock_recipe() TO authenticated;

REVOKE ALL ON FUNCTION app_private.owns_attachment(bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.owns_attachment(bigint,bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.owns_attachment(bigint,bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.owns_attachment(bigint,bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.owns_post(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.owns_post(bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.owns_post(bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.owns_post(bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.owns_recipe(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.owns_recipe(bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.owns_recipe(bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.owns_recipe(bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.owns_restaurant(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.owns_restaurant(bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.owns_restaurant(bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.owns_restaurant(bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.protect_ingredient_name() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.protect_ingredient_name() TO PUBLIC;

REVOKE ALL ON FUNCTION app_private.public_post(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.public_post(bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.public_post(bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.public_post(bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.read_attachment(bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.read_attachment(bigint,bigint) TO PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.read_attachment(bigint,bigint) TO anon;

GRANT EXECUTE ON FUNCTION app_private.read_attachment(bigint,bigint) TO authenticated;

REVOKE ALL ON FUNCTION app_private.refresh_ingredient_completeness() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.refresh_ingredient_completeness() TO anon;

GRANT EXECUTE ON FUNCTION app_private.refresh_ingredient_completeness() TO authenticated;

REVOKE ALL ON FUNCTION app_private.register_ingredient_name() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.retain_moderation_history() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION app_private.stamp_edit() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.stamp_edit() TO anon;

GRANT EXECUTE ON FUNCTION app_private.stamp_edit() TO authenticated;

REVOKE ALL ON FUNCTION app_private.validate_relations() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.validate_relations() TO anon;

GRANT EXECUTE ON FUNCTION app_private.validate_relations() TO authenticated;

REVOKE ALL ON FUNCTION catalog_recipe_is_public(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION catalog_recipe_is_public(bigint) TO service_role;

REVOKE ALL ON FUNCTION create_post_comment(bigint,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION create_post_comment(bigint,text) TO authenticated;

REVOKE ALL ON FUNCTION create_post_with_recipe(bigint,text,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION create_post_with_recipe(bigint,text,text,jsonb,jsonb) TO authenticated;

REVOKE ALL ON FUNCTION create_user_profile() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION create_user_profile() TO PUBLIC;

REVOKE ALL ON FUNCTION get_catalog_dish(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION get_catalog_dish(bigint) TO service_role;

REVOKE ALL ON FUNCTION get_catalog_recipe(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION get_catalog_recipe(bigint) TO service_role;

REVOKE ALL ON FUNCTION get_public_post(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION get_public_post(bigint) TO anon;

GRANT EXECUTE ON FUNCTION get_public_post(bigint) TO authenticated;

REVOKE ALL ON FUNCTION get_public_posts(integer,integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION get_public_posts(integer,integer) TO anon;

GRANT EXECUTE ON FUNCTION get_public_posts(integer,integer) TO authenticated;

REVOKE ALL ON FUNCTION hide_report(bigint,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION hide_report(bigint,text) TO authenticated;

REVOKE ALL ON FUNCTION match_dishes(bigint[],boolean,integer,integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION match_dishes(bigint[],boolean,integer,integer) TO anon;

GRANT EXECUTE ON FUNCTION match_dishes(bigint[],boolean,integer,integer) TO authenticated;

GRANT EXECUTE ON FUNCTION match_dishes(bigint[],boolean,integer,integer) TO service_role;

REVOKE ALL ON FUNCTION match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) TO anon;

GRANT EXECUTE ON FUNCTION match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) TO authenticated;

GRANT EXECUTE ON FUNCTION match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) TO service_role;

REVOKE ALL ON FUNCTION match_recipes(bigint[],numeric,numeric) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION match_recipes(bigint[],numeric,numeric) TO anon;

GRANT EXECUTE ON FUNCTION match_recipes(bigint[],numeric,numeric) TO authenticated;

REVOKE ALL ON FUNCTION moderate_content(text,bigint,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION moderate_content(text,bigint,text) TO authenticated;

REVOKE ALL ON FUNCTION nearby_restaurants(double precision,double precision,double precision) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION nearby_restaurants(double precision,double precision,double precision) TO anon;

GRANT EXECUTE ON FUNCTION nearby_restaurants(double precision,double precision,double precision) TO authenticated;

REVOKE ALL ON FUNCTION normalize_ingredient_name(text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION normalize_ingredient_name(text) TO PUBLIC;

GRANT EXECUTE ON FUNCTION normalize_ingredient_name(text) TO anon;

GRANT EXECUTE ON FUNCTION normalize_ingredient_name(text) TO authenticated;

GRANT EXECUTE ON FUNCTION normalize_ingredient_name(text) TO service_role;

REVOKE ALL ON FUNCTION recipe_allergy_assessment(bigint,bigint[]) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION recipe_allergy_assessment(bigint,bigint[]) TO anon;

GRANT EXECUTE ON FUNCTION recipe_allergy_assessment(bigint,bigint[]) TO authenticated;

GRANT EXECUTE ON FUNCTION recipe_allergy_assessment(bigint,bigint[]) TO service_role;

REVOKE ALL ON FUNCTION resolve_ingredient(text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION resolve_ingredient(text) TO anon;

GRANT EXECUTE ON FUNCTION resolve_ingredient(text) TO authenticated;

GRANT EXECUTE ON FUNCTION resolve_ingredient(text) TO service_role;

REVOKE ALL ON FUNCTION resolve_report(bigint,text,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION resolve_report(bigint,text,text) TO authenticated;

REVOKE ALL ON FUNCTION saved_dishes() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION saved_dishes() TO authenticated;

REVOKE ALL ON FUNCTION search_catalog_dishes(text,text[],text,text,integer,bigint[],integer,integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION search_catalog_dishes(text,text[],text,text,integer,bigint[],integer,integer) TO service_role;

REVOKE ALL ON FUNCTION search_dishes(text,bigint[],integer,boolean,bigint[]) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION search_dishes(text,bigint[],integer,boolean,bigint[]) TO anon;

GRANT EXECUTE ON FUNCTION search_dishes(text,bigint[],integer,boolean,bigint[]) TO authenticated;

REVOKE ALL ON FUNCTION search_ingredients(text,integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION search_ingredients(text,integer) TO anon;

GRANT EXECUTE ON FUNCTION search_ingredients(text,integer) TO authenticated;

GRANT EXECUTE ON FUNCTION search_ingredients(text,integer) TO service_role;

REVOKE ALL ON FUNCTION search_public_dishes(text,integer,integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION search_public_dishes(text,integer,integer) TO service_role;

REVOKE ALL ON FUNCTION set_account_state(uuid,text,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION set_account_state(uuid,text,text) TO authenticated;

REVOKE ALL ON FUNCTION set_post_reaction(bigint,boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION set_post_reaction(bigint,boolean) TO authenticated;

REVOKE ALL ON FUNCTION share_public_post(bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION share_public_post(bigint) TO authenticated;

GRANT USAGE ON SEQUENCE "app_private"."du_lieu_tho_id_seq" TO "authenticated";

GRANT USAGE ON SEQUENCE "app_private"."du_lieu_tho_id_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."bai_dang_ma_bai_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."bai_dang_ma_bai_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."bao_cao_ma_bao_cao_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."bao_cao_ma_bao_cao_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."binh_luan_ma_bl_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."binh_luan_ma_bl_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."cong_thuc_ma_ct_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."cong_thuc_ma_ct_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."han_che_an_uong_ma_han_che_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."han_che_an_uong_ma_han_che_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."luot_chia_se_ma_chia_se_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."luot_chia_se_ma_chia_se_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."mon_an_ma_mon_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."mon_an_ma_mon_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."nguyen_lieu_ma_nl_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."nguyen_lieu_ma_nl_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."nguyen_lieu_nhom_di_ung_ma_anh_xa_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."nguyen_lieu_nhom_di_ung_ma_anh_xa_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."nhom_di_ung_ma_nhom_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."nhom_di_ung_ma_nhom_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."quan_an_ma_quan_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."quan_an_ma_quan_seq" TO "authenticated";

GRANT USAGE ON SEQUENCE "public"."tag_ma_tag_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."tag_ma_tag_seq" TO "service_role";

GRANT SELECT, USAGE ON SEQUENCE "public"."tep_dinh_kem_ma_tep_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."tep_dinh_kem_ma_tep_seq" TO "authenticated";

GRANT SELECT, USAGE ON SEQUENCE "public"."thuoc_tinh_mon_ma_tt_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."thuoc_tinh_mon_ma_tt_seq" TO "authenticated";

COMMIT;
