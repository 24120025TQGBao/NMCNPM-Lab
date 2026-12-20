-- Empty disposable database only. Runs the DB15 and schema-v2 regressions first.
\set ON_ERROR_STOP on
\ir schema_v2_security.sql
\ir ../legacy-migrations/202611300001_db17_community_security.sql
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
-- Emulate broad legacy permissive policies; restrictive policies must still win.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['bao_cao','nhat_ky_kiem_duyet','cam_xuc','binh_luan'] LOOP
  EXECUTE format('CREATE POLICY legacy_open ON public.%I FOR ALL TO anon,authenticated USING(true) WITH CHECK(true)',t);
 END LOOP;
END $$;
SELECT test_assert((SELECT count(*)=4 AND bool_and(relrowsecurity) FROM pg_class
 WHERE oid IN ('bao_cao'::regclass,'nhat_ky_kiem_duyet'::regclass,'cam_xuc'::regclass,'binh_luan'::regclass)), 'four DB17 tables enable RLS');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
INSERT INTO bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bai,ly_do) VALUES (17001,auth.uid(),81002,'Report post');
INSERT INTO bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bl,ly_do) VALUES (17002,auth.uid(),81001,'Report comment');
SELECT test_assert((SELECT count(*)=2 FROM bao_cao),'reporter reads own reports');
SELECT test_assert((SELECT count(*)=0 FROM nhat_ky_kiem_duyet),'member cannot read audit');
SELECT test_reject($q$INSERT INTO bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) VALUES ('00000000-0000-0000-0000-000000000082',81001,'Forgery')$q$,'42501','no forged reporter');
SELECT test_reject($q$SELECT hide_report(17001,'member')$q$,'42501','member cannot hide reports');
WITH changed AS (UPDATE bao_cao SET an_luc=now() WHERE ma_bao_cao=17001 RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'reporter cannot change moderation fields');
SELECT test_reject($q$SELECT set_account_state(auth.uid(),'LOCKED','member')$q$,'42501','member cannot lock accounts');
INSERT INTO binh_luan(ma_bl,ma_bai,ma_tac_gia,noi_dung,parent_id) VALUES (17001,81001,auth.uid(),'Reply',81001);
UPDATE binh_luan SET noi_dung='Own edit' WHERE ma_bl=17001;
INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81001,'DISLIKE');
DELETE FROM cam_xuc WHERE ma_nd=auth.uid() AND ma_bai=81001 AND loai_cam_xuc='DISLIKE';
SELECT test_assert(NOT EXISTS(SELECT 1 FROM cam_xuc WHERE loai_cam_xuc='DISLIKE'),'owner removes own reaction');

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
SELECT test_assert((SELECT count(*)=0 FROM bao_cao),'other member cannot read reports');
WITH changed AS (UPDATE binh_luan SET noi_dung='Intrusion' WHERE ma_bl=17001 RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'cannot edit another comment');
WITH changed AS (DELETE FROM cam_xuc WHERE ma_bai=81001 RETURNING 1)
 SELECT test_assert((SELECT count(*)=0 FROM changed),'cannot remove another reaction');
SELECT test_reject($q$INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES ('00000000-0000-0000-0000-000000000081',81002,'LIKE')$q$,'42501','no forged reaction');

SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
SELECT test_assert((SELECT count(*)=2 FROM bao_cao),'active admin reads reports');
SELECT test_reject($q$SELECT hide_report(17001,'   ')$q$,'22023','hide requires reason');
SELECT test_reject($q$SELECT hide_report(99999,'missing')$q$,'P0002','missing report rejected');
SELECT resolve_report(17001,'DISMISSED','Reviewed');
SELECT hide_report(17001,'Archive resolved report');
SELECT hide_report(17002,'Archive pending report');
SELECT test_assert((SELECT an_luc IS NOT NULL AND trang_thai='DISMISSED' AND ly_do_xu_ly='Reviewed' FROM bao_cao WHERE ma_bao_cao=17001),'hide preserves resolution');
SELECT test_assert((SELECT an_luc IS NOT NULL AND trang_thai='PENDING' FROM bao_cao WHERE ma_bao_cao=17002),'pending report can be hidden');
SELECT test_assert((SELECT count(*)=3 FROM nhat_ky_kiem_duyet WHERE loai_doi_tuong='bao_cao'),'resolution and both hides audited');
SELECT resolve_report(17002,'DISMISSED','Review archived report');
SELECT test_assert((SELECT an_luc IS NOT NULL AND trang_thai='DISMISSED' FROM bao_cao WHERE ma_bao_cao=17002),'hidden pending report can still be resolved');
SELECT test_reject($q$INSERT INTO nhat_ky_kiem_duyet(loai_doi_tuong,ma_doi_tuong,trang_thai_sau) VALUES ('bao_cao','fake','HIDDEN')$q$,'42501','admin cannot forge audit');
SELECT test_reject('DELETE FROM nhat_ky_kiem_duyet','42501','admin cannot delete audit');
SELECT test_reject($q$SELECT hide_report(17001,'again')$q$,'P0002','repeated hide rejected');
SELECT test_reject('UPDATE bao_cao SET an_luc=NULL WHERE ma_bao_cao=17001','23514','cannot unhide report');
SELECT test_reject('DELETE FROM bao_cao WHERE ma_bao_cao=17001','42501','admin cannot hard delete report');
SELECT test_reject($q$SELECT set_account_state(auth.uid(),'LOCKED','self')$q$,'22023','cannot lock self');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000082','INVALID','bad')$q$,'22023','invalid account state');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000082','LOCKED',' ')$q$,'22023','lock requires reason');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000099','LOCKED','missing')$q$,'P0002','missing account rejected');
SELECT set_config('app.moderation_reason','outer context',true);
SELECT set_account_state('00000000-0000-0000-0000-000000000082','LOCKED','Lock from backend');
SELECT test_assert(current_setting('app.moderation_reason')='outer context','RPC restores caller reason');
SELECT test_assert((SELECT trang_thai='LOCKED' FROM nguoi_dung WHERE ma_nd='00000000-0000-0000-0000-000000000082'),'backend RPC locks account');
SELECT moderate_content('COMMENT',81001,'Hide parent');
SELECT test_assert(EXISTS(SELECT 1 FROM binh_luan WHERE ma_bl=17001),'hiding parent retains child');
SELECT moderate_content('POST',81002,'Hide post');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
SELECT test_reject($q$INSERT INTO binh_luan(ma_bai,ma_tac_gia,noi_dung) VALUES (81001,auth.uid(),'locked')$q$,'42501','locked member cannot comment');
SELECT test_reject($q$INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81001,'LIKE')$q$,'42501','locked member cannot react');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000084',true);
SELECT test_assert((SELECT count(*)=0 FROM bao_cao),'locked admin cannot read reports');
SELECT test_assert((SELECT count(*)=0 FROM nhat_ky_kiem_duyet),'locked admin cannot read audit');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000082','ACTIVE','locked admin')$q$,'42501','locked admin cannot unlock');
SELECT test_reject($q$SELECT hide_report(17001,'locked admin')$q$,'42501','locked admin cannot hide');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
SELECT set_account_state('00000000-0000-0000-0000-000000000082','ACTIVE','Unlock from backend');
SELECT test_assert((SELECT count(*)=2 AND bool_and(ma_nguoi_thuc_hien=auth.uid() AND vai_tro_luc_xu_ly='ADMIN' AND ly_do IS NOT NULL)
 FROM nhat_ky_kiem_duyet WHERE loai_doi_tuong='nguoi_dung' AND ma_doi_tuong='00000000-0000-0000-0000-000000000082'),'lock/unlock both retain actor and reason');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81001,'LIKE');
SELECT test_reject($q$INSERT INTO cam_xuc(ma_nd,ma_bai,loai_cam_xuc) VALUES (auth.uid(),81002,'LIKE')$q$,'23514','cannot react to hidden post');
SELECT test_reject($q$INSERT INTO binh_luan(ma_bai,ma_tac_gia,noi_dung) VALUES (81002,auth.uid(),'hidden')$q$,'23514','cannot comment on hidden post');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000081',true);
SELECT test_assert((SELECT count(*)=0 FROM bao_cao),'hidden reports disappear for reporter');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true);
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true);
SELECT test_assert((SELECT count(*)=0 FROM bao_cao),'guest cannot read reports');
SELECT test_reject('SELECT * FROM nhat_ky_kiem_duyet','42501','guest cannot read audit');
SELECT test_assert((SELECT count(*)=1 FROM binh_luan),'guest sees public child but no hidden parent');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000082','LOCKED','guest')$q$,'42501','guest cannot call account RPC');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
SELECT test_reject('DELETE FROM bao_cao','42501','service cannot hard delete reports');
SELECT test_reject('TRUNCATE nhat_ky_kiem_duyet','42501','service cannot truncate audit');
SELECT test_reject($q$SELECT set_account_state('00000000-0000-0000-0000-000000000082','LOCKED','no admin JWT')$q$,'42501','service key alone cannot call account RPC');
RESET ROLE;
SELECT set_config('request.jwt.claim.role','',true);
SELECT test_reject('DELETE FROM bao_cao','23514','trusted SQL cannot delete reports');
SELECT test_reject('TRUNCATE bao_cao','23514','trusted SQL cannot truncate reports');
SELECT test_reject('UPDATE nhat_ky_kiem_duyet SET ly_do=''rewrite''','23514','trusted SQL cannot rewrite audit');
SELECT test_reject('DELETE FROM nhat_ky_kiem_duyet','23514','trusted SQL cannot delete audit');
SELECT test_reject('TRUNCATE nhat_ky_kiem_duyet','23514','trusted SQL cannot truncate audit');
SELECT test_assert((SELECT count(*)=2 FROM bao_cao),'report rows retained');
ROLLBACK;
