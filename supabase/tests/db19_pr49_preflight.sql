\set ON_ERROR_STOP on
-- Run after PR #49 migrations 001–005 on an isolated local PostgreSQL database.
DO $$
BEGIN
  IF current_database() !~ '^db19_pr49_' THEN
    RAISE EXCEPTION 'Use a disposable local database named db19_pr49_*';
  END IF;
END $$;

BEGIN;
-- The PostgreSQL-only fixture supplies auth.uid()/auth.role(), but no Auth schema grants.
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE FUNCTION pg_temp.check_result(ok boolean, label text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL %', label; END IF;
  RETURN 'PASS ' || label;
END $$;
CREATE FUNCTION pg_temp.expect_rejection(statement text, expected_state text, label text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = expected_state THEN RETURN 'PASS ' || label; END IF;
    RAISE;
  END;
  RAISE EXCEPTION 'FAIL %', label;
END $$;
INSERT INTO auth.users VALUES ('00000000-0000-4000-8000-000000009019');
INSERT INTO nguoi_dung(ma_nd) VALUES ('00000000-0000-4000-8000-000000009019');
INSERT INTO mon_an(ma_mon, ten_mon, trang_thai) OVERRIDING SYSTEM VALUE
VALUES (19001,'DB19 local public','ACTIVE'),(19002,'DB19 local hidden','HIDDEN');
INSERT INTO cong_thuc(ma_ct, ma_mon, ten_ct, trang_thai) OVERRIDING SYSTEM VALUE
VALUES (19001,19001,'DB19 local recipe','ACTIVE'),(19002,19002,'DB19 local hidden recipe','HIDDEN');
INSERT INTO nguyen_lieu(ma_nl, ten_nl) OVERRIDING SYSTEM VALUE
VALUES (19001,'DB19 local mapped'),(19002,'DB19 local unknown'),(19003,'DB19 local unmapped');
INSERT INTO nhom_di_ung(ma_nhom, slug, ten_nhom) VALUES (19001,'db19-local-group','DB19 local group');
INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl, ma_nhom, chua_ro)
VALUES (19001,19001,false);
SELECT pg_temp.check_result((SELECT count(*)=3 FROM nguyen_lieu_nhom_di_ung
  WHERE ma_nl IN (19001,19002,19003) AND ma_nhom IS NULL AND chua_ro),
  'new ingredients default to unknown');
DELETE FROM nguyen_lieu_nhom_di_ung WHERE ma_nl IN (19001,19003) AND ma_nhom IS NULL;
INSERT INTO ct_nguyen_lieu(ma_ct, ma_nl, vai_tro_nl)
VALUES (19001,19001,'PRIMARY'),(19001,19002,'SECONDARY'),(19001,19003,'SECONDARY');
SELECT pg_temp.check_result((SELECT nguon IS NULL AND url_nguon IS NULL AND giay_phep IS NULL
 AND ngay_thu_thap IS NULL FROM cong_thuc WHERE ma_ct=19001), 'nullable recipe provenance');
SELECT pg_temp.expect_rejection($q$INSERT INTO nguyen_lieu(ten_nl) VALUES (' db19 LOCAL mapped ')$q$,
 '23505', 'duplicate normalized ingredient');
SELECT pg_temp.expect_rejection($q$INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl) VALUES (19001,19001)$q$,
 '23505', 'duplicate recipe ingredient');
SELECT pg_temp.expect_rejection($q$INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl) VALUES (19001,19999)$q$,
 '23503', 'missing ingredient foreign key');
SELECT pg_temp.expect_rejection($q$INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl) VALUES (19999,19001)$q$,
 '23503', 'missing recipe foreign key');
SELECT pg_temp.expect_rejection($q$INSERT INTO cong_thuc(ma_mon,ten_ct) VALUES (19999,'DB19 local orphan')$q$,
 '23503', 'missing dish foreign key');
SELECT pg_temp.expect_rejection($q$INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (19002,19001,true)$q$,
 '23514', 'invalid unknown allergy marker');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true);
SELECT pg_temp.check_result((SELECT count(*) = 1 FROM mon_an WHERE ma_mon IN (19001,19002)), 'guest dish visibility');
SELECT pg_temp.check_result((SELECT count(*) = 1 FROM cong_thuc WHERE ma_ct IN (19001,19002)), 'guest recipe visibility');
SELECT pg_temp.check_result((SELECT excluded AND unknown_ingredient_ids=ARRAY[19002,19003]::bigint[]
 FROM recipe_allergy_assessment(19001,ARRAY[19001]::bigint[])), 'known group excludes and both forms of unknown are reported');
SELECT pg_temp.expect_rejection($q$INSERT INTO mon_an(ten_mon) VALUES ('DB19 local guest')$q$,
 '42501', 'guest cannot insert catalog dish');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009019',true);
SELECT pg_temp.expect_rejection($q$INSERT INTO nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro) VALUES (19003,NULL,true)$q$,
 '42501', 'regular member cannot curate allergy mappings');
RESET ROLE;
SELECT r.rolname, c.relname
FROM pg_roles r CROSS JOIN pg_class c
WHERE r.rolname IN ('anon','authenticated') AND c.relnamespace='public'::regnamespace
  AND c.relname IN ('mon_an','cong_thuc','nguyen_lieu','ct_nguyen_lieu','nguyen_lieu_nhom_di_ung')
  AND has_table_privilege(r.oid,c.oid,'TRUNCATE')
ORDER BY 1,2;
ROLLBACK;
