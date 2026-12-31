-- Disable BE13 write RPCs while retaining account and dietary restrictions.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.update_own_profile(text,text),
  public.replace_own_allergies(bigint[],jsonb) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
