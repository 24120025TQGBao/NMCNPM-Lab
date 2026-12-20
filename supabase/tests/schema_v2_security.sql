-- Disposable empty database only. Includes existing DB15 integration regression.
\set ON_ERROR_STOP on
\ir db15_remaining.sql
\ir ../legacy-migrations/202611290001_schema_v2_security.sql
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
SELECT test_assert(NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','app_private') AND c.relkind='r' AND NOT c.relrowsecurity),'all v2 tables enable RLS');
CREATE POLICY accidentally_open_post ON bai_dang FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
CREATE POLICY accidentally_open_account ON nguoi_dung FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
CREATE POLICY accidentally_open_eating_profile ON ho_so_an_uong FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true);
SELECT test_assert((SELECT count(*)=2 FROM bai_dang),'guest reads public posts');
SELECT test_assert((SELECT count(*)=0 FROM nguoi_dung),'guest cannot read accounts');
SELECT test_assert((SELECT count(*)=0 FROM ho_so_an_uong),'guest cannot read eating profiles');
SELECT test_reject($q$UPDATE bai_dang SET noi_dung='guest'$q$,'42501','guest cannot edit');
SELECT test_reject('SELECT * FROM app_private.ingredient_merge_audit','42501','guest cannot read merge audit');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
UPDATE bai_dang SET noi_dung='Owner edit' WHERE ma_bai=81001;
UPDATE nguoi_dung SET ten_hien_thi='Owner name' WHERE ma_nd=auth.uid();
UPDATE ho_so_an_uong SET ghi_chu_an_uong='Own note' WHERE ma_nd=auth.uid();
SELECT test_assert((SELECT noi_dung='Owner edit' FROM bai_dang WHERE ma_bai=81001),'owner can edit own post');
WITH changed AS (UPDATE bai_dang SET noi_dung='intrusion' WHERE ma_bai=81002 RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'member cannot edit another post');
WITH changed AS (UPDATE nguoi_dung SET ten_hien_thi='intrusion' WHERE ma_nd='00000000-0000-0000-0000-000000000082' RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'member cannot edit another account');
WITH changed AS (UPDATE ho_so_an_uong SET ghi_chu_an_uong='intrusion' WHERE ma_nd='00000000-0000-0000-0000-000000000082' RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'member cannot edit another eating profile');
SELECT test_reject($q$UPDATE nguoi_dung SET vai_tro='ADMIN' WHERE ma_nd=auth.uid()$q$,'42501','cannot promote self');
SELECT test_reject($q$UPDATE bai_dang SET ma_tac_gia='00000000-0000-0000-0000-000000000082' WHERE ma_bai=81001$q$,'42501','cannot transfer authorship');
SELECT test_reject($q$UPDATE cong_thuc SET trang_thai_du_lieu='DA_RA_SOAT' WHERE ma_ct=81001$q$,'42501','owner cannot self approve provenance');
SELECT test_reject($q$UPDATE cong_thuc SET nguon='fabricated' WHERE ma_ct=81001$q$,'42501','owner cannot rewrite source');
SELECT test_reject($q$INSERT INTO cong_thuc(ma_mon,ma_nguoi_tao,ten_ct,nguon) VALUES (81001,auth.uid(),'Forgery','fabricated')$q$,'42501','owner cannot insert curated source');
UPDATE cong_thuc SET servings=2 WHERE ma_ct=81001;
SELECT test_assert((SELECT servings=2 FROM cong_thuc WHERE ma_ct=81001),'owner can edit ordinary recipe fields');
-- Pre-existing definer RPC still creates recipes using default provenance.
SELECT create_post_with_recipe(81001,'RPC regression','Content',
 '[{"name":"Fixture ingredient A","quantity":1,"unit":"g","role":"PRIMARY"}]',
 '[{"content":"Cook"}]');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
SELECT test_reject($q$UPDATE bai_dang SET noi_dung='admin rewrite' WHERE ma_bai=81002$q$,'42501','admin cannot rewrite another author content');
SELECT test_reject($q$UPDATE nguoi_dung SET ten_hien_thi='admin rewrite' WHERE ma_nd='00000000-0000-0000-0000-000000000082'$q$,'42501','admin cannot rewrite another display profile');
SELECT test_assert((SELECT count(*)=1 FROM ho_so_an_uong),'admin reads own eating profile only');
SELECT moderate_content('POST',81002,'RLS acceptance');
UPDATE cong_thuc SET nguon='TV4 reviewed source',trang_thai_du_lieu='DA_RA_SOAT' WHERE ma_ct=81001;
SELECT test_assert((SELECT nguon='TV4 reviewed source' FROM cong_thuc WHERE ma_ct=81001),'active admin curates provenance');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000084',true);
WITH changed AS (UPDATE bai_dang SET noi_dung='locked' WHERE ma_bai=81001 RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'locked admin cannot edit');
SELECT test_reject($q$SELECT moderate_content('POST',81001,'locked')$q$,'42501','locked admin cannot moderate');
SELECT test_assert((SELECT count(*)=0 FROM ho_so_an_uong),'locked admin cannot read private profiles');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
SELECT set_config('request.jwt.claim.role','',true);
SELECT test_assert((SELECT noi_dung='Content' AND trang_thai='HIDDEN' FROM bai_dang WHERE ma_bai=81002),'other post preserved except authorized moderation');
SELECT test_assert((SELECT ten_hien_thi='Người dùng' FROM nguoi_dung WHERE ma_nd='00000000-0000-0000-0000-000000000082'),'other display profile unchanged');
ROLLBACK;
