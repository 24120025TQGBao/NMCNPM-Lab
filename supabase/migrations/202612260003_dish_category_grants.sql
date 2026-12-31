-- KAN-297 / DO05 reconciliation: grant full SELECT on public.thuoc_tinh_mon to
-- service_role (superseding the two-column grant in 202612130001 without
-- backfilling an older migration timestamp).
BEGIN;

GRANT SELECT ON public.thuoc_tinh_mon TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
