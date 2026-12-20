-- psql only, as superuser against an EMPTY DISPOSABLE database.
\set ON_ERROR_STOP on
\ir fixture.sql
\ir ../apply.sql

INSERT INTO auth.users VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003');
INSERT INTO public.nguoi_dung(ma_nd,vai_tro,trang_thai) VALUES
 ('00000000-0000-0000-0000-000000000001','USER','ACTIVE'),
 ('00000000-0000-0000-0000-000000000002','ADMIN','ACTIVE'),
 ('00000000-0000-0000-0000-000000000003','ADMIN','LOCKED');

-- Real technical-role write, including identity sequence permissions.
SET ROLE service_role;
INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho,giay_phep)
 VALUES ('fixture','https://example.test/recipe','HTML',E'<html>\n  raw &amp; text\n</html>','CC BY 4.0'),
        ('fixture','https://example.test/api','JSON',E'{ "b": 2, "a": 1 }\n',NULL);
RESET ROLE;
-- Rerunning must preserve snapshots and reset ACLs without losing worker access.
\ir ../legacy-migrations/202611280001_raw_crawler_data.sql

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

SELECT test_assert(to_regclass('public.du_lieu_tho') IS NULL,'no public API table');
SELECT test_assert((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
 WHERE oid='app_private.du_lieu_tho'::regclass),'RLS enabled and forced');
SELECT test_assert(NOT EXISTS (SELECT FROM pg_constraint WHERE contype='f'
 AND (conrelid='app_private.du_lieu_tho'::regclass OR confrelid='app_private.du_lieu_tho'::regclass)),
 'raw data has no FK links in either direction');
SELECT test_assert(NOT has_table_privilege('anon','app_private.du_lieu_tho','SELECT'), 'anon has no SELECT grant');

SET LOCAL ROLE service_role;
SELECT test_assert((SELECT count(*)=2 FROM app_private.du_lieu_tho),'crawler rows survive rerun');
SELECT test_assert((SELECT noi_dung_tho=E'{ "b": 2, "a": 1 }\n' AND giay_phep IS NULL
 FROM app_private.du_lieu_tho WHERE loai_noi_dung='JSON'),'raw JSON formatting preserved / license unknown');
SELECT test_assert((SELECT noi_dung_tho=E'<html>\n  raw &amp; text\n</html>'
 FROM app_private.du_lieu_tho WHERE loai_noi_dung='HTML'),'raw HTML preserved');
SELECT test_assert((SELECT bool_and(trang_thai_xu_ly='CHUA_CHUAN_HOA' AND ngay_thu_thap IS NOT NULL)
 FROM app_private.du_lieu_tho),'crawler defaults');
UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly='DA_CHUAN_HOA' WHERE loai_noi_dung='HTML';
UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly='LOI' WHERE loai_noi_dung='JSON';
SELECT test_assert((SELECT count(*)=2 FROM app_private.du_lieu_tho
 WHERE trang_thai_xu_ly IN ('DA_CHUAN_HOA','LOI')),'DA08 reads and updates both processing outcomes');
INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho)
 VALUES ('retry','https://example.test/recipe','HTML','<html>new snapshot</html>');
SELECT test_assert((SELECT count(*)=3 FROM app_private.du_lieu_tho),'recrawl keeps separate snapshots');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET loai_noi_dung='XML'$q$,'23514','content type domain');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly='PUBLIC'$q$,'23514','processing status domain');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET nguon=E' \t\n'$q$,'23514','source nonblank');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET url_nguon='file:///tmp/raw'$q$,'23514','HTTP source URL required');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET noi_dung_tho=' '$q$,'23514','payload nonblank');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET ngay_thu_thap=NULL$q$,'23502','collection time required');
SELECT test_reject($q$UPDATE app_private.du_lieu_tho SET giay_phep=' '$q$,'23514','license null or nonblank');
SELECT test_reject($q$DELETE FROM app_private.du_lieu_tho$q$,'42501','worker cannot delete raw evidence');
SELECT test_reject($q$TRUNCATE app_private.du_lieu_tho$q$,'42501','worker cannot truncate');
RESET ROLE;

SET LOCAL ROLE anon;
SELECT test_reject($q$SELECT * FROM app_private.du_lieu_tho$q$,'42501','guest cannot read');
SELECT test_reject($q$INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho)
 VALUES ('guest','https://example.test','HTML','private')$q$,'42501','guest cannot write');
RESET ROLE;

-- Simulate accidental grants/permissive policies: the restrictive RLS must still protect data.
GRANT SELECT, INSERT, UPDATE ON app_private.du_lieu_tho TO anon;
CREATE POLICY accidental_open ON app_private.du_lieu_tho FOR ALL TO anon, authenticated
 USING (true) WITH CHECK (true);
SET LOCAL ROLE anon;
SELECT test_assert((SELECT count(*)=0 FROM app_private.du_lieu_tho),'guest RLS remains closed after accidental grant');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
SELECT test_assert((SELECT count(*)=0 FROM app_private.du_lieu_tho),'member cannot read even with permissive policy');
SELECT test_reject($q$INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho)
 VALUES ('member','https://example.test','HTML','private')$q$,'42501','member cannot write');
UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly='CHUA_CHUAN_HOA';
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
SELECT test_assert((SELECT count(*)=2 FROM app_private.du_lieu_tho WHERE trang_thai_xu_ly IN ('DA_CHUAN_HOA','LOI')),
 'member could not update hidden rows');
INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho)
 VALUES ('admin','https://example.test/admin','JSON','{}');
UPDATE app_private.du_lieu_tho SET trang_thai_xu_ly='DA_CHUAN_HOA' WHERE nguon='admin';
SELECT test_assert((SELECT count(*)=1 FROM app_private.du_lieu_tho WHERE nguon='admin'
 AND trang_thai_xu_ly='DA_CHUAN_HOA'),'active admin can insert, read, update');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
SELECT test_assert((SELECT count(*)=0 FROM app_private.du_lieu_tho),'locked admin cannot read');
SELECT test_reject($q$INSERT INTO app_private.du_lieu_tho(nguon,url_nguon,loai_noi_dung,noi_dung_tho)
 VALUES ('locked','https://example.test','HTML','private')$q$,'42501','locked admin cannot write');
SELECT set_config('request.jwt.claim.sub','',true);
SELECT test_assert((SELECT count(*)=0 FROM app_private.du_lieu_tho),'missing identity cannot read');
RESET ROLE;
ROLLBACK;
