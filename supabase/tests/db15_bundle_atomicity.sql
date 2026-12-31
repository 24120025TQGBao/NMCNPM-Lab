-- EMPTY DISPOSABLE database only. An intentional error inside the bundle MUST roll everything back.
\set ON_ERROR_STOP on
\ir recipe_provenance.sql
ALTER TABLE public.cam_xuc DROP CONSTRAINT cam_xuc_pkey;
ALTER TABLE public.cam_xuc ADD PRIMARY KEY (ma_bai,ma_nd);
ALTER TABLE public.bai_dang ADD CONSTRAINT bai_dang_type_target CHECK (true);

-- Expected failure: unexpected reaction key. Continue to the bundle's final COMMIT,
-- which PostgreSQL turns into ROLLBACK for the aborted transaction.
\set ON_ERROR_STOP off
\ir ../db15_remaining.sql
\set ON_ERROR_STOP on

DO $$ BEGIN
 IF to_regclass('public.ho_so_an_uong') IS NOT NULL
   OR to_regclass('public.nhom_di_ung') IS NOT NULL
   OR to_regclass('public.ban_nhap_cong_thuc') IS NOT NULL
   OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='binh_luan' AND column_name='parent_id') THEN
   RAISE EXCEPTION 'FAIL: failed bundle left partial schema changes';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.bai_dang'::regclass
   AND conname='bai_dang_type_target') THEN
   RAISE EXCEPTION 'FAIL: failed bundle dropped legacy CHECK';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.cam_xuc'::regclass
   AND contype='p' AND pg_get_constraintdef(oid)='PRIMARY KEY (ma_bai, ma_nd)') THEN
   RAISE EXCEPTION 'FAIL: failed bundle changed the unexpected key';
 END IF;
 RAISE NOTICE 'PASS: failed bundle rolls back profiles, classification, comment edges and CHECK changes';
END $$;
