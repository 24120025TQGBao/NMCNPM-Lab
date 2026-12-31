-- EMPTY DISPOSABLE PostgreSQL database only, as superuser. Includes the hosted legacy draft CHECK.
\set ON_ERROR_STOP on
\ir fixture.sql
\ir ../legacy-migrations/202611110001_integrity.sql
\ir ../legacy-migrations/202611110002_access.sql
\ir ../legacy-migrations/202611110003_moderation.sql
\ir ../legacy-migrations/202611110004_queries.sql
\ir ../legacy-migrations/202611210001_discovery_metadata.sql
\ir ../legacy-migrations/202611210002_ingredient_dictionary.sql
\ir ../legacy-migrations/202611220001_dish_matching.sql
\ir ../legacy-migrations/202611220003_be09_catalog_read.sql
\ir ../legacy-migrations/202611230001_service_role_grants.sql
\ir ../legacy-migrations/202611280001_raw_crawler_data.sql
\ir ../legacy-migrations/202611280002_recipe_provenance.sql

INSERT INTO auth.users VALUES
 ('00000000-0000-0000-0000-000000000081'),('00000000-0000-0000-0000-000000000082'),
 ('00000000-0000-0000-0000-000000000083'),('00000000-0000-0000-0000-000000000084');
INSERT INTO nguoi_dung(ma_nd,vai_tro,trang_thai) VALUES
 ('00000000-0000-0000-0000-000000000081','USER','ACTIVE'),
 ('00000000-0000-0000-0000-000000000082','USER','ACTIVE'),
 ('00000000-0000-0000-0000-000000000083','ADMIN','ACTIVE'),
 ('00000000-0000-0000-0000-000000000084','ADMIN','LOCKED');
INSERT INTO mon_an(ma_mon,ten_mon) VALUES (81001,'Existing shared dish'),(81002,'Other dish');
INSERT INTO nguyen_lieu(ma_nl,ten_nl) VALUES (81001,'Fixture ingredient A'),(81002,'Fixture ingredient B');
INSERT INTO cong_thuc(ma_ct,ma_mon,ten_ct,thoi_gian_phut,ma_nguoi_tao) VALUES
 (81001,81001,'Allergenic variant',20,'00000000-0000-0000-0000-000000000081'),
 (81002,81001,'Alternative variant',20,NULL);
INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl,so_luong,don_vi,vai_tro_nl) VALUES
 (81001,81001,100,'g','PRIMARY'),(81002,81002,100,'g','PRIMARY');
INSERT INTO buoc_cong_thuc VALUES (81001,1,'Cook A'),(81002,1,'Cook B');
UPDATE cong_thuc SET trang_thai_thanh_phan='COMPLETE';
INSERT INTO bai_dang(ma_bai,ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai) VALUES
 (81001,'00000000-0000-0000-0000-000000000081','RECIPE',81001,'Public post','Content','PUBLIC'),
 (81002,'00000000-0000-0000-0000-000000000082','RECIPE',81002,'Other post','Content','PUBLIC');
INSERT INTO cam_xuc VALUES ('00000000-0000-0000-0000-000000000081',81001,'LIKE',now());
INSERT INTO binh_luan(ma_bl,ma_bai,ma_tac_gia,noi_dung) VALUES
 (81001,81001,'00000000-0000-0000-0000-000000000081','Existing root');
INSERT INTO thuoc_tinh_mon(ma_tt,nhom_tt,gia_tri) VALUES (81001,'fixture','taste');
INSERT INTO so_thich_nguoi_dung VALUES ('00000000-0000-0000-0000-000000000081',81001);
INSERT INTO mon_yeu_thich(ma_nd,ma_mon) VALUES ('00000000-0000-0000-0000-000000000081',81001);
-- Reproduce the extra hosted CHECK absent from the reconstructed fixture.
ALTER TABLE bai_dang ADD CONSTRAINT bai_dang_type_target CHECK (
 (loai_bai='RECIPE' AND ma_ct IS NOT NULL AND ma_quan IS NULL AND ma_mon_da_dung IS NULL AND gia_da_tra IS NULL)
 OR (loai_bai='REVIEW' AND ma_quan IS NOT NULL AND ma_ct IS NULL));
CREATE TEMP TABLE before_db15_remaining AS
 SELECT 'account' kind,to_jsonb(n) data FROM nguoi_dung n
 UNION ALL SELECT 'recipe',to_jsonb(c) FROM cong_thuc c
 UNION ALL SELECT 'ingredient',to_jsonb(n) FROM nguyen_lieu n
 UNION ALL SELECT 'reaction',to_jsonb(c) FROM cam_xuc c
 UNION ALL SELECT 'post',to_jsonb(b) FROM bai_dang b
 UNION ALL SELECT 'comment',to_jsonb(b) FROM binh_luan b
 UNION ALL SELECT 'favorite',to_jsonb(f) FROM mon_yeu_thich f
 UNION ALL SELECT 'preference',to_jsonb(s) FROM so_thich_nguoi_dung s;

\ir ../db15_remaining.sql

BEGIN;
CREATE FUNCTION public.test_assert(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',label; END IF; END $$;
CREATE FUNCTION public.test_reject(statement text,expected_state text,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement;
 EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE=expected_state THEN RETURN; END IF;
  RAISE EXCEPTION 'FAIL: %, expected %, got %: %',label,expected_state,SQLSTATE,SQLERRM;
 END;
 RAISE EXCEPTION 'FAIL: %, unexpectedly succeeded',label;
END $$;
CREATE TEMP TABLE after_db15_remaining AS
 SELECT 'account' kind,to_jsonb(n) data FROM nguoi_dung n
 UNION ALL SELECT 'recipe',to_jsonb(c) FROM cong_thuc c
 UNION ALL SELECT 'ingredient',to_jsonb(n) FROM nguyen_lieu n
 UNION ALL SELECT 'reaction',to_jsonb(c) FROM cam_xuc c
 UNION ALL SELECT 'post',to_jsonb(b) FROM bai_dang b
 UNION ALL SELECT 'comment',to_jsonb(b)-'parent_id' FROM binh_luan b
 UNION ALL SELECT 'favorite',to_jsonb(f) FROM mon_yeu_thich f
 UNION ALL SELECT 'preference',to_jsonb(s) FROM so_thich_nguoi_dung s;
SELECT test_assert(NOT EXISTS (
 (SELECT * FROM before_db15_remaining EXCEPT ALL SELECT * FROM after_db15_remaining)
 UNION ALL (SELECT * FROM after_db15_remaining EXCEPT ALL SELECT * FROM before_db15_remaining)
),'legacy accounts/recipes/reactions/comments/preferences/favorites unchanged');
SELECT test_assert((SELECT count(*)=4 FROM ho_so_an_uong),'existing users have one eating profile');
SELECT test_assert((SELECT count(*)=2 AND bool_and(chua_ro AND ma_nhom IS NULL) FROM nguyen_lieu_nhom_di_ung),'legacy ingredients explicitly unknown');
SELECT test_reject($q$INSERT INTO ho_so_an_uong(ma_nd) VALUES ('00000000-0000-0000-0000-000000000081')$q$,'23505','one profile per account');
SELECT test_reject($q$INSERT INTO ho_so_an_uong(ma_nd) VALUES ('00000000-0000-0000-0000-000000000099')$q$,'23503','profile account FK');
SELECT test_reject($q$INSERT INTO mon_yeu_thich(ma_nd,ma_mon) VALUES ('00000000-0000-0000-0000-000000000081',81001)$q$,'23505','favorite unique per user/dish');
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000085');
INSERT INTO nguoi_dung(ma_nd) VALUES ('00000000-0000-0000-0000-000000000085');
SELECT test_assert(EXISTS(SELECT 1 FROM ho_so_an_uong WHERE ma_nd='00000000-0000-0000-0000-000000000085'),'new account gets profile');
INSERT INTO nguyen_lieu(ma_nl,ten_nl) VALUES (81003,'Fixture new ingredient');
SELECT test_assert(EXISTS(SELECT 1 FROM nguyen_lieu_nhom_di_ung WHERE ma_nl=81003 AND chua_ro),'new ingredient gets unknown marker');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
INSERT INTO nhom_di_ung(ma_nhom,slug,ten_nhom) VALUES (81001,'fixture-group','Fixture group');
INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (81001,81001,false);
SELECT test_reject('INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (81001,81001,false)','23505','known mapping unique');
SELECT test_reject('INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (99999,81001,false)','23503','ingredient FK');
SELECT test_reject('INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (81003,99999,false)','23503','group FK');
SELECT test_reject('INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (81003,81001,true)','23514','unknown marker cannot assert known group');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
INSERT INTO di_ung_ho_so VALUES (auth.uid(),81001);
SELECT test_reject('INSERT INTO di_ung_ho_so VALUES (auth.uid(),81001)','23505','saved allergy unique');
SELECT test_reject('INSERT INTO di_ung_ho_so VALUES (auth.uid(),99999)','23503','saved allergy group FK');
SELECT test_reject($q$INSERT INTO di_ung_ho_so VALUES ('00000000-0000-0000-0000-000000000082',81001)$q$,'42501','cannot write another profile allergy');
UPDATE ho_so_an_uong SET ghi_chu_an_uong='Personal eating note' WHERE ma_nd=auth.uid();
SELECT test_assert((SELECT count(*)=1 FROM ho_so_an_uong),'own profile only');
SELECT test_reject($q$INSERT INTO nhom_di_ung(slug,ten_nhom) VALUES ('member','Not curator')$q$,'42501','member cannot curate');
SELECT test_assert((SELECT excluded FROM recipe_allergy_assessment(81001)),'known group excluded even while partly unknown');
SELECT test_assert((SELECT unknown_ingredient_ids=ARRAY[81002::bigint] AND NOT excluded FROM recipe_allergy_assessment(81002)),'unknown retained with warning');
SELECT test_assert((SELECT ma_ct=81002 FROM match_dishes_v2(ARRAY[81001::bigint,81002::bigint]) WHERE ma_mon=81001),'filter before choosing alternative recipe');
SELECT test_assert(NOT EXISTS(SELECT 1 FROM match_recipes(ARRAY[81001::bigint])),'legacy matching honors saved group');
SELECT test_assert((SELECT ma_ct=81002 FROM match_dishes(ARRAY[81001::bigint,81002::bigint]) WHERE ma_mon=81001),'legacy dish contract honors saved group');

INSERT INTO bai_dang(ma_bai,ma_tac_gia,loai_bai,tieu_de,noi_dung) VALUES
 (81003,auth.uid(),'RECIPE','Draft without recipe','Draft text');
INSERT INTO ban_nhap_cong_thuc(ma_bai,du_lieu) VALUES (81003,'{"ingredients":[{"name":"unfinished"}]}');
SELECT test_assert((SELECT count(*)=1 FROM ban_nhap_cong_thuc),'owner reads draft payload');
SELECT test_reject('UPDATE bai_dang SET trang_thai=''PUBLIC'' WHERE ma_bai=81003','23514','cannot publish without recipe');
SELECT test_reject('INSERT INTO ban_nhap_cong_thuc(ma_bai) VALUES (81001)','23514','cannot attach draft payload to public post');
INSERT INTO binh_luan(ma_bl,ma_bai,ma_tac_gia,noi_dung,parent_id) VALUES
 (81002,81001,auth.uid(),'Child',81001),(81003,81001,auth.uid(),'Grandchild',81002),
 (81004,81001,auth.uid(),'Further reply',81003);
SELECT test_assert((SELECT parent_id=81003 FROM binh_luan WHERE ma_bl=81004),'multiple reply levels');
SELECT test_reject($q$INSERT INTO binh_luan(ma_bai,ma_tac_gia,noi_dung,parent_id) VALUES (81002,auth.uid(),'Wrong post',81001)$q$,'23514','same post parent required');
SELECT test_reject('UPDATE binh_luan SET parent_id=81004 WHERE ma_bl=81001','23514','no reparenting cycles');
SELECT test_reject($q$INSERT INTO binh_luan(ma_bl,ma_bai,ma_tac_gia,noi_dung,parent_id) VALUES (81005,81001,auth.uid(),'Self',81005)$q$,'23514','no self parent');
INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81001,'DISLIKE');
SELECT test_assert((SELECT count(*)=2 FROM cam_xuc WHERE ma_bai=81001),'multiple reaction types per user');
SELECT test_reject($q$INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81001,'LIKE')$q$,'23505','same reaction triple rejected');
INSERT INTO luot_chia_se(ma_nd,ma_bai) VALUES (auth.uid(),81001),(auth.uid(),81001);
SELECT test_assert((SELECT count(*)=2 FROM luot_chia_se),'each share event retained');
SELECT test_reject($q$INSERT INTO luot_chia_se(ma_nd,ma_bai) VALUES ('00000000-0000-0000-0000-000000000082',81001)$q$,'42501','cannot impersonate sharer');
SELECT test_reject('INSERT INTO luot_chia_se(ma_nd,ma_bai) VALUES (auth.uid(),81003)','23514','cannot share draft');

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
SELECT test_assert((SELECT count(*)=0 FROM di_ung_ho_so),'other user cannot read allergies');
SELECT test_assert((SELECT count(*)=0 FROM ban_nhap_cong_thuc),'other user cannot read draft payload');
SELECT test_assert((SELECT count(*)=0 FROM luot_chia_se),'other user cannot enumerate sharing history');
INSERT INTO han_che_nguyen_lieu VALUES (auth.uid(),81002,'AVOID');
SELECT test_assert((SELECT excluded FROM recipe_allergy_assessment(81002)),'direct restrictions retained');
SELECT test_assert((SELECT excluded FROM recipe_allergy_assessment(81001,ARRAY[81001::bigint])),'temporary plus stored restrictions');

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
SELECT moderate_content('COMMENT',81001,'Fixture moderation');
SELECT test_assert((SELECT count(*)=3 FROM binh_luan WHERE parent_id IS NOT NULL),'hiding parent preserves descendants');
SELECT test_reject($q$INSERT INTO binh_luan(ma_bai,ma_tac_gia,noi_dung,parent_id) VALUES (81001,auth.uid(),'Hidden parent',81001)$q$,'23514','cannot reply to hidden parent');
SELECT moderate_content('POST',81001,'Fixture moderation');
SELECT test_assert((SELECT count(*)>=2 FROM nhat_ky_kiem_duyet WHERE ma_doi_tuong='81001'),'moderation logs retained');
SELECT set_account_state('00000000-0000-0000-0000-000000000082','LOCKED','Fixture lock');
SELECT test_assert((SELECT trang_thai='LOCKED' FROM nguoi_dung WHERE ma_nd='00000000-0000-0000-0000-000000000082'),'middleware-readable lock state');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
SELECT test_reject('INSERT INTO luot_chia_se(ma_nd,ma_bai) VALUES (auth.uid(),81001)','23514','cannot share hidden post');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
SELECT test_reject('UPDATE nhat_ky_kiem_duyet SET ly_do=''rewrite''','23514','history immutable even to trusted SQL');
SELECT test_reject('DELETE FROM nhat_ky_kiem_duyet','23514','history undeletable');
SELECT test_reject('TRUNCATE nhat_ky_kiem_duyet','23514','history cannot truncate');

CREATE POLICY accidentally_open_profile ON ho_so_an_uong FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
CREATE POLICY accidentally_open_allergies ON di_ung_ho_so FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
SET LOCAL ROLE anon;
SELECT test_assert((SELECT count(*)=0 FROM ho_so_an_uong),'guest profile privacy despite permissive policy');
SELECT test_assert((SELECT count(*)=0 FROM di_ung_ho_so),'guest allergy privacy despite permissive policy');
SELECT test_assert((SELECT excluded FROM recipe_allergy_assessment(81001,ARRAY[81001::bigint])),'guest temporary allergy');
SELECT test_assert((SELECT unknown_ingredient_ids=ARRAY[81002::bigint] AND NOT excluded FROM recipe_allergy_assessment(81002,ARRAY[81001::bigint])),'guest unknown warning');
SELECT test_reject('SELECT * FROM recipe_allergy_assessment(81002,ARRAY[99999::bigint])','22023','invalid temporary group rejected');
SELECT test_reject('SELECT * FROM ban_nhap_cong_thuc','42501','guest cannot read payload');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000084',true);
SELECT test_assert((SELECT count(*)=0 FROM ho_so_an_uong),'locked admin cannot read private profiles');
SELECT test_reject($q$INSERT INTO nhom_di_ung(slug,ten_nhom) VALUES ('locked','Locked')$q$,'42501','locked admin cannot curate');
SELECT test_reject('INSERT INTO di_ung_ho_so VALUES (auth.uid(),81001)','42501','locked account cannot save allergy');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
UPDATE nguyen_lieu_nhom_di_ung SET chua_ro=false WHERE ma_nl=81002 AND ma_nhom IS NULL;
SELECT test_assert((SELECT NOT excluded AND cardinality(unknown_ingredient_ids)=0
 FROM recipe_allergy_assessment(81002,ARRAY[81001::bigint])),'reviewed no-group differs from unknown');
DELETE FROM nguyen_lieu_nhom_di_ung WHERE ma_nl=81002;
SELECT test_assert((SELECT unknown_ingredient_ids=ARRAY[81002::bigint]
 FROM recipe_allergy_assessment(81002,ARRAY[81001::bigint])),'missing classification is unknown, never assumed safe');
ROLLBACK;
