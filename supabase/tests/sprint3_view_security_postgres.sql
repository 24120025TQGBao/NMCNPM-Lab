-- Run after secure_recipe_view on a disposable Supabase local database.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.mon_an(ma_mon,ten_mon,trang_thai) OVERRIDING SYSTEM VALUE
VALUES (92901,'Security view test','ACTIVE');
INSERT INTO public.cong_thuc(ma_ct,ma_mon,ten_ct,trang_thai,thoi_gian_phut)
OVERRIDING SYSTEM VALUE VALUES (92901,92901,'Hidden recipe','HIDDEN',10);
SET LOCAL ROLE anon;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.thong_tin_cong_thuc WHERE ma_ct=92901)
 THEN RAISE EXCEPTION 'anon can read hidden recipe through view'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
