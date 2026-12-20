-- DB20. Requires app_private.is_admin() from migration 202611110002.
-- Keep app_private outside PostgREST's exposed schemas. DA05/DA08 use server SQL.
-- Safe to rerun this file alone; no links to the public dish catalog.
BEGIN;

CREATE TABLE IF NOT EXISTS app_private.du_lieu_tho (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nguon text NOT NULL CHECK (nguon ~ '[^[:space:]]'),
  url_nguon text NOT NULL CHECK (url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
  loai_noi_dung text NOT NULL CHECK (loai_noi_dung IN ('HTML', 'JSON')),
  noi_dung_tho text NOT NULL CHECK (noi_dung_tho ~ '[^[:space:]]'),
  ngay_thu_thap timestamptz NOT NULL DEFAULT now(),
  trang_thai_xu_ly text NOT NULL DEFAULT 'CHUA_CHUAN_HOA'
    CHECK (trang_thai_xu_ly IN ('CHUA_CHUAN_HOA', 'DA_CHUAN_HOA', 'LOI')),
  giay_phep text CHECK (giay_phep IS NULL OR giay_phep ~ '[^[:space:]]')
);

CREATE INDEX IF NOT EXISTS du_lieu_tho_processing_queue
  ON app_private.du_lieu_tho (trang_thai_xu_ly, ngay_thu_thap, id);

COMMENT ON TABLE app_private.du_lieu_tho IS
  'DB20: private crawler snapshots for DA05/DA08; never expose app_private via PostgREST.';
COMMENT ON COLUMN app_private.du_lieu_tho.noi_dung_tho IS
  'Original HTML/JSON text, preserved without parsing or JSONB reserialization.';
COMMENT ON COLUMN app_private.du_lieu_tho.giay_phep IS
  'Source license text or URL; NULL means unknown, not permission to publish.';

ALTER TABLE app_private.du_lieu_tho ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_private.du_lieu_tho FORCE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.du_lieu_tho FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE app_private.du_lieu_tho_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA app_private TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON app_private.du_lieu_tho TO authenticated, service_role;
GRANT USAGE ON SEQUENCE app_private.du_lieu_tho_id_seq TO authenticated, service_role;

-- Paired policies prevent an accidental permissive policy from widening access.
-- service_role is the existing trusted server role with BYPASSRLS.
DROP POLICY IF EXISTS raw_data_admin_allow ON app_private.du_lieu_tho;
DROP POLICY IF EXISTS raw_data_admin_limit ON app_private.du_lieu_tho;
CREATE POLICY raw_data_admin_allow ON app_private.du_lieu_tho
  AS PERMISSIVE FOR ALL TO authenticated
  USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());
CREATE POLICY raw_data_admin_limit ON app_private.du_lieu_tho
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (app_private.is_admin()) WITH CHECK (app_private.is_admin());

COMMIT;
