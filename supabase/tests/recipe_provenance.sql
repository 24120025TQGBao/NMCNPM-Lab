-- psql only; EMPTY DISPOSABLE database as superuser. Never run on hosted data.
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

INSERT INTO public.mon_an(ma_mon,ten_mon,trang_thai) VALUES
 (90001,'Legacy active dish','ACTIVE'), (90002,'Legacy hidden dish','HIDDEN');
INSERT INTO public.cong_thuc(ma_ct,ma_mon,ten_ct,thoi_gian_phut,trang_thai) VALUES
 (90001,90001,'Legacy recipe',25,'ACTIVE'), (90002,90002,'Unknown time',NULL,'HIDDEN');
INSERT INTO public.nguyen_lieu(ma_nl,ten_nl) VALUES (90001,'Nguyên liệu kiểm thử');
INSERT INTO public.ct_nguyen_lieu(ma_ct,ma_nl,so_luong,don_vi,vai_tro_nl)
 VALUES (90001,90001,100,'g','PRIMARY');
INSERT INTO public.buoc_cong_thuc VALUES (90001,1,'Legacy instruction');
UPDATE public.cong_thuc SET trang_thai_thanh_phan='COMPLETE' WHERE ma_ct=90001;
CREATE TEMP TABLE before_db15a AS
 SELECT 'mon_an' AS kind,to_jsonb(m) AS data FROM public.mon_an m
 UNION ALL SELECT 'cong_thuc',to_jsonb(c) FROM public.cong_thuc c
 UNION ALL SELECT 'ct_nguyen_lieu',to_jsonb(i) FROM public.ct_nguyen_lieu i
 UNION ALL SELECT 'buoc_cong_thuc',to_jsonb(b) FROM public.buoc_cong_thuc b;

\ir ../legacy-migrations/202611280002_recipe_provenance.sql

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
 RAISE EXCEPTION 'FAIL: %, statement unexpectedly succeeded',label;
END $$;
CREATE TEMP TABLE after_db15a AS
 SELECT 'mon_an' AS kind,to_jsonb(m)-ARRAY['nguon','url_nguon','giay_phep','ngay_thu_thap','trang_thai_du_lieu'] AS data FROM public.mon_an m
 UNION ALL SELECT 'cong_thuc',to_jsonb(c)-ARRAY['nguon','url_nguon','giay_phep','ngay_thu_thap','trang_thai_du_lieu','servings'] FROM public.cong_thuc c
 UNION ALL SELECT 'ct_nguyen_lieu',to_jsonb(i) FROM public.ct_nguyen_lieu i
 UNION ALL SELECT 'buoc_cong_thuc',to_jsonb(b) FROM public.buoc_cong_thuc b;
SELECT test_assert(NOT EXISTS (
 (SELECT * FROM before_db15a EXCEPT ALL SELECT * FROM after_db15a)
 UNION ALL (SELECT * FROM after_db15a EXCEPT ALL SELECT * FROM before_db15a)
),'all legacy rows and values preserved, including COMPLETE, quantities and roles');
SELECT test_assert((SELECT bool_and(nguon IS NULL AND url_nguon IS NULL AND giay_phep IS NULL
 AND ngay_thu_thap IS NULL AND trang_thai_du_lieu='CHUA_RA_SOAT') FROM mon_an),'legacy dish defaults');
SELECT test_assert((SELECT bool_and(nguon IS NULL AND url_nguon IS NULL AND giay_phep IS NULL
 AND ngay_thu_thap IS NULL AND trang_thai_du_lieu='CHUA_RA_SOAT' AND servings IS NULL) FROM cong_thuc),'legacy recipe defaults');

-- The reconstructed fixture does not include Supabase's service-role write grants.
-- Simulate the existing trusted crawler/backend grant, not a migration ACL change.
GRANT SELECT, INSERT, UPDATE ON public.mon_an, public.cong_thuc TO service_role;
SET LOCAL ROLE service_role;
INSERT INTO mon_an(ma_mon,ten_mon) VALUES (90003,'New dish without provenance');
INSERT INTO cong_thuc(ma_ct,ma_mon,ten_ct) VALUES (90003,90003,'New recipe without servings');
SELECT test_assert((SELECT trang_thai_du_lieu='CHUA_RA_SOAT' AND servings IS NULL FROM cong_thuc WHERE ma_ct=90003),'old insert contract works');
UPDATE mon_an SET nguon='Dish source',url_nguon='https://example.test/dish',giay_phep='CC BY 4.0',
 ngay_thu_thap='2026-11-27 15:00:00+07',trang_thai_du_lieu='DA_RA_SOAT' WHERE ma_mon=90001;
UPDATE cong_thuc SET nguon='Recipe source',url_nguon='https://example.test/recipe',giay_phep=NULL,
 ngay_thu_thap='2026-11-27 08:00:00+00',trang_thai_du_lieu='CAN_BO_SUNG',servings=4 WHERE ma_ct=90001;
SELECT test_assert((SELECT nguon='Recipe source' AND giay_phep IS NULL AND servings=4
 AND ngay_thu_thap='2026-11-27 08:00:00+00'::timestamptz FROM cong_thuc WHERE ma_ct=90001),'crawler metadata and UTC instant retained');
SELECT test_assert((SELECT nguon='Dish source' FROM mon_an WHERE ma_mon=90001),'recipe source independent from dish');
RESET ROLE;

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mon_an','cong_thuc'] LOOP
  PERFORM test_reject(format('UPDATE %I SET nguon=E'' \t\n''',t),'23514',t||' rejects blank source');
  PERFORM test_reject(format('UPDATE %I SET giay_phep='' ''',t),'23514',t||' rejects blank license');
  PERFORM test_reject(format('UPDATE %I SET url_nguon=''file:///tmp/source''',t),'23514',t||' rejects non-HTTP URL');
  PERFORM test_reject(format('UPDATE %I SET url_nguon=''https://example.test/has space''',t),'23514',t||' rejects URL whitespace');
  PERFORM test_reject(format('UPDATE %I SET trang_thai_du_lieu=''PUBLIC''',t),'23514',t||' separates review and visibility');
  PERFORM test_reject(format('UPDATE %I SET trang_thai_du_lieu=NULL',t),'23502',t||' requires review state');
 END LOOP;
END $$;
SELECT test_reject('UPDATE cong_thuc SET servings=0','23514','reject zero servings');
SELECT test_reject('UPDATE cong_thuc SET servings=-1','23514','reject negative servings');
SET LOCAL ROLE anon;
SELECT test_assert((SELECT count(*)=0 FROM mon_an WHERE ma_mon=90002),'hidden dish still hidden');
SELECT test_assert((SELECT count(*)=0 FROM cong_thuc WHERE ma_ct=90002),'hidden recipe still hidden');
SELECT test_assert((SELECT count(*)=1 FROM mon_an WHERE ma_mon=90001 AND nguon='Dish source'),'visible provenance readable');
SELECT test_reject($q$UPDATE mon_an SET nguon='Guest'$q$,'42501','guest cannot edit sources');
RESET ROLE;
ROLLBACK;
