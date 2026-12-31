BEGIN;

-- Older hosted databases can still have the dietary-notes overload.
DO $$
BEGIN
  IF to_regprocedure('public.update_own_profile(text,text,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.update_own_profile(text, text, text)
      FROM PUBLIC, anon, authenticated, service_role;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
