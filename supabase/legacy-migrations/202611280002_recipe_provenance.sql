-- DB15a. Apply once after the existing migrations; PO03 review before hosted deployment.
-- No legacy content updates, invented sources or collection timestamps.
BEGIN;

ALTER TABLE public.mon_an
  ADD COLUMN nguon text DEFAULT NULL,
  ADD COLUMN url_nguon text DEFAULT NULL,
  ADD COLUMN giay_phep text DEFAULT NULL,
  ADD COLUMN ngay_thu_thap timestamptz DEFAULT NULL,
  ADD COLUMN trang_thai_du_lieu text NOT NULL DEFAULT 'CHUA_RA_SOAT',
  ADD CONSTRAINT db15a_dish_source_nonblank CHECK (nguon IS NULL OR nguon ~ '[^[:space:]]'),
  ADD CONSTRAINT db15a_dish_source_url CHECK (url_nguon IS NULL OR url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
  ADD CONSTRAINT db15a_dish_license_nonblank CHECK (giay_phep IS NULL OR giay_phep ~ '[^[:space:]]'),
  ADD CONSTRAINT db15a_dish_data_status CHECK (trang_thai_du_lieu IN ('CHUA_RA_SOAT', 'CAN_BO_SUNG', 'DA_RA_SOAT'));

ALTER TABLE public.cong_thuc
  ADD COLUMN nguon text DEFAULT NULL,
  ADD COLUMN url_nguon text DEFAULT NULL,
  ADD COLUMN giay_phep text DEFAULT NULL,
  ADD COLUMN ngay_thu_thap timestamptz DEFAULT NULL,
  ADD COLUMN trang_thai_du_lieu text NOT NULL DEFAULT 'CHUA_RA_SOAT',
  ADD COLUMN servings integer DEFAULT NULL,
  ADD CONSTRAINT db15a_recipe_source_nonblank CHECK (nguon IS NULL OR nguon ~ '[^[:space:]]'),
  ADD CONSTRAINT db15a_recipe_source_url CHECK (url_nguon IS NULL OR url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
  ADD CONSTRAINT db15a_recipe_license_nonblank CHECK (giay_phep IS NULL OR giay_phep ~ '[^[:space:]]'),
  ADD CONSTRAINT db15a_recipe_data_status CHECK (trang_thai_du_lieu IN ('CHUA_RA_SOAT', 'CAN_BO_SUNG', 'DA_RA_SOAT')),
  ADD CONSTRAINT db15a_recipe_servings_positive CHECK (servings > 0);

COMMENT ON COLUMN public.mon_an.nguon IS 'Source of the dish record; NULL means unknown. Does not imply recipe provenance.';
COMMENT ON COLUMN public.cong_thuc.nguon IS 'Source of this particular recipe; not inherited from the dish.';
COMMENT ON COLUMN public.mon_an.url_nguon IS 'Original HTTP/HTTPS source URL; NULL when unknown or not applicable.';
COMMENT ON COLUMN public.cong_thuc.url_nguon IS 'Original HTTP/HTTPS recipe source URL; NULL when unknown or not applicable.';
COMMENT ON COLUMN public.mon_an.giay_phep IS 'License text/name/URL; NULL means unknown, not permission to publish.';
COMMENT ON COLUMN public.cong_thuc.giay_phep IS 'License text/name/URL; NULL means unknown, not permission to publish.';
COMMENT ON COLUMN public.mon_an.ngay_thu_thap IS 'Actual collection timestamp; NULL for unknown legacy history.';
COMMENT ON COLUMN public.cong_thuc.ngay_thu_thap IS 'Actual collection timestamp; NULL for unknown legacy history.';
COMMENT ON COLUMN public.mon_an.trang_thai_du_lieu IS 'Data review status: CHUA_RA_SOAT, CAN_BO_SUNG, DA_RA_SOAT. Separate from visibility and crawler processing; not a publication or safety approval.';
COMMENT ON COLUMN public.cong_thuc.trang_thai_du_lieu IS 'Data review status; independent of visibility and ingredient completeness. Not a publication or safety approval.';
COMMENT ON COLUMN public.cong_thuc.servings IS 'Positive integer serving count; NULL means unknown, including legacy recipes.';

NOTIFY pgrst, 'reload schema';
COMMIT;
