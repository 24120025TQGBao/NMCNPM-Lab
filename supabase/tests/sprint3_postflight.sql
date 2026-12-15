-- Read-only snapshot. Run before/after each migration with psql -X -v ON_ERROR_STOP=1.
SELECT now() AS captured_at, current_database() AS database_name, version() AS postgres_version;
SELECT CASE WHEN to_regclass('supabase_migrations.schema_migrations') IS NULL
  THEN 'history absent' ELSE 'history present' END AS migration_history;
DO $$ DECLARE r record; BEGIN
 IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
  RAISE NOTICE 'migration history exists';
 END IF;
END $$;
SELECT 'nguoi_dung' AS table_name,count(*) AS rows FROM public.nguoi_dung
UNION ALL SELECT 'han_che_an_uong',count(*) FROM public.han_che_an_uong
UNION ALL SELECT 'cam_xuc',count(*) FROM public.cam_xuc
UNION ALL SELECT 'bao_cao',count(*) FROM public.bao_cao
UNION ALL SELECT 'du_lieu_tho',count(*) FROM app_private.du_lieu_tho;
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','app_private') AND c.relname IN
 ('ho_so_an_uong','han_che_an_uong','cam_xuc','du_lieu_tho') ORDER BY 1;
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
 p.prosecdef AS security_definer, p.proacl::text AS acl
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN
 ('update_own_profile','get_own_allergies','replace_own_allergies',
  'resolve_report','set_post_reaction','match_dishes_v2',
  'get_public_posts','get_public_post','get_public_post_comments','create_post_comment') ORDER BY 1,2;
SELECT relname, reloptions FROM pg_class WHERE oid='public.thong_tin_cong_thuc'::regclass;
