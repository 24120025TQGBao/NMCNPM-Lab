-- Compatibility rollback of BE13 writes. Retain ho_so_an_uong, trigger, RLS,
-- data and read RPC so no profile/restriction information is destroyed.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.update_own_profile(text,text,text),
  public.replace_own_allergies(bigint[],jsonb) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
