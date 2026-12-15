BEGIN;
GRANT SELECT (nhom_tt, gia_tri) ON public.thuoc_tinh_mon TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
