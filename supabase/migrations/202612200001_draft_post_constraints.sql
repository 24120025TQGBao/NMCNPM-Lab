-- DB18 / BE24 (contract 10.12 mục 6 & 10.13 mục 1, 8):
-- 1. Nới NOT NULL và CHECK trên bai_dang.tieu_de, bai_dang.noi_dung cho bản nháp (DRAFT)
--    và bản nháp đã xóa mềm (DELETED khi chưa gắn công thức/quán), không cần ghi tiêu đề giả.
-- 2. Nới CHECK bai_dang_target cho phép xóa mềm bản nháp RECIPE chưa có ma_ct
--    (trang_thai IN ('DRAFT', 'DELETED')).
-- Bài PUBLIC và HIDDEN vẫn bắt buộc đầy đủ tieu_de, noi_dung (không rỗng) và ma_ct/ma_quan.
BEGIN;

ALTER TABLE public.bai_dang
  ALTER COLUMN tieu_de DROP NOT NULL,
  ALTER COLUMN noi_dung DROP NOT NULL;

ALTER TABLE public.bai_dang
  DROP CONSTRAINT IF EXISTS bai_dang_tieu_de_nonblank,
  DROP CONSTRAINT IF EXISTS bai_dang_noi_dung_check,
  DROP CONSTRAINT IF EXISTS bai_dang_noi_dung_nonblank,
  DROP CONSTRAINT IF EXISTS bai_dang_target;

ALTER TABLE public.bai_dang
  ADD CONSTRAINT bai_dang_tieu_de_nonblank CHECK (
    trang_thai = 'DRAFT'::text
    OR (trang_thai = 'DELETED'::text AND ma_ct IS NULL AND ma_quan IS NULL)
    OR (tieu_de IS NOT NULL AND tieu_de ~ '[^[:space:]]'::text)
  ),
  ADD CONSTRAINT bai_dang_noi_dung_check CHECK (
    trang_thai = 'DRAFT'::text
    OR (trang_thai = 'DELETED'::text AND ma_ct IS NULL AND ma_quan IS NULL)
    OR (noi_dung IS NOT NULL AND length(btrim(noi_dung)) > 0)
  ),
  ADD CONSTRAINT bai_dang_noi_dung_nonblank CHECK (
    trang_thai = 'DRAFT'::text
    OR (trang_thai = 'DELETED'::text AND ma_ct IS NULL AND ma_quan IS NULL)
    OR (noi_dung IS NOT NULL AND noi_dung ~ '[^[:space:]]'::text)
  ),
  ADD CONSTRAINT bai_dang_target CHECK (
    (
      loai_bai = 'RECIPE'::text
      AND ma_quan IS NULL
      AND ma_mon_da_dung IS NULL
      AND gia_da_tra IS NULL
      AND (trang_thai = ANY (ARRAY['DRAFT'::text, 'DELETED'::text]) OR ma_ct IS NOT NULL)
    ) OR (
      loai_bai = 'REVIEW'::text
      AND ma_ct IS NULL
      AND (trang_thai = ANY (ARRAY['DRAFT'::text, 'DELETED'::text]) OR ma_quan IS NOT NULL)
    )
  );

COMMENT ON CONSTRAINT bai_dang_target ON public.bai_dang IS
  'RECIPE requires ma_ct and REVIEW requires ma_quan when PUBLIC/HIDDEN; DRAFT and soft-deleted drafts may omit target.';

NOTIFY pgrst, 'reload schema';

COMMIT;
