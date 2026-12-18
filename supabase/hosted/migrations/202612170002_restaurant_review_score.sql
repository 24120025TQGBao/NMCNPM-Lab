BEGIN;

ALTER TABLE public.bai_dang
  ADD COLUMN diem_danh_gia smallint,
  ADD CONSTRAINT bai_dang_review_score_check CHECK (
    diem_danh_gia IS NULL
    OR (loai_bai = 'REVIEW' AND diem_danh_gia BETWEEN 1 AND 5)
  );

COMMENT ON COLUMN public.bai_dang.diem_danh_gia IS
  'Optional 1–5 star score for a restaurant review. NULL means no score.';

NOTIFY pgrst, 'reload schema';

COMMIT;
