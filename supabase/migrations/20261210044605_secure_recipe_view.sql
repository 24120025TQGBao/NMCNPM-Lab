-- The hosted view inherits owner privileges and bypasses recipe RLS unless
-- security_invoker is enabled. Preserve its columns and existing grants.
BEGIN;
ALTER VIEW public.thong_tin_cong_thuc SET (security_invoker = true);
NOTIFY pgrst,'reload schema';
COMMIT;
