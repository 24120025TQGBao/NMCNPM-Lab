-- Read-only checks after the DB15 remaining bundle; Supabase SQL Editor as postgres.
SELECT name, to_regclass('public.'||name) IS NOT NULL AS exists
FROM unnest(ARRAY['ho_so_an_uong','nhom_di_ung','nguyen_lieu_nhom_di_ung',
 'di_ung_ho_so','ban_nhap_cong_thuc','luot_chia_se']) AS t(name);

SELECT table_name,column_name,data_type,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public'
 AND ((table_name='binh_luan' AND column_name='parent_id')
 OR table_name IN ('ho_so_an_uong','nhom_di_ung','nguyen_lieu_nhom_di_ung',
 'di_ung_ho_so','ban_nhap_cong_thuc','luot_chia_se'))
ORDER BY table_name,ordinal_position;

SELECT conrelid::regclass AS table_name,conname,pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE conrelid IN (
 'public.cam_xuc'::regclass,'public.binh_luan'::regclass,'public.bai_dang'::regclass,
 'public.ho_so_an_uong'::regclass,'public.di_ung_ho_so'::regclass,
 'public.nguyen_lieu_nhom_di_ung'::regclass,'public.mon_yeu_thich'::regclass)
ORDER BY 1,2;

SELECT c.relname,c.relrowsecurity AS rls_enabled FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('ho_so_an_uong','nhom_di_ung','nguyen_lieu_nhom_di_ung',
 'di_ung_ho_so','ban_nhap_cong_thuc','luot_chia_se');
SELECT tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND policyname LIKE 'db15_%' ORDER BY tablename,policyname;

SELECT
 (SELECT count(*) FROM nguoi_dung) AS account_count,
 (SELECT count(*) FROM ho_so_an_uong) AS eating_profile_count,
 (SELECT count(*) FROM nguyen_lieu) AS ingredient_count,
 (SELECT count(*) FROM nguyen_lieu n WHERE NOT EXISTS (
   SELECT 1 FROM nguyen_lieu_nhom_di_ung a WHERE a.ma_nl=n.ma_nl)) AS ingredients_without_classification;

SELECT p.oid::regprocedure AS function_name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('recipe_allergy_assessment','match_dishes_v2','set_account_state','moderate_content','resolve_report');
