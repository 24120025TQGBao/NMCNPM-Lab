-- psql -X -At -v ON_ERROR_STOP=1 -f supabase/tests/sprint3_counts.sql > counts.json
SELECT jsonb_build_object(
 'captured_at', now(),
 'database', current_database(),
 'users', (SELECT count(*) FROM public.nguoi_dung),
 'restrictions', (SELECT count(*) FROM public.han_che_an_uong),
 'reactions', (SELECT count(*) FROM public.cam_xuc),
 'reports', (SELECT count(*) FROM public.bao_cao),
 'raw_crawler', (SELECT count(*) FROM app_private.du_lieu_tho)
);
