-- Compatibility rollback when the application returns to the boolean API.
-- Keep the reaction type column and all DISLIKE rows. The legacy wrapper
-- executes the protected text implementation as owner after the new public
-- signature is revoked. auth.uid() still identifies the JWT caller.
BEGIN;
CREATE OR REPLACE FUNCTION public.set_post_reaction(p_post_id bigint,p_liked boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  IF p_liked IS NULL THEN RAISE EXCEPTION 'ERR_VALIDATION'; END IF;
  SELECT public.set_post_reaction(p_post_id,
    CASE WHEN p_liked THEN 'like'::text ELSE NULL::text END) INTO result;
  RETURN result - 'dislike_count';
END;
$$;
REVOKE ALL ON FUNCTION public.set_post_reaction(bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_post_reaction(bigint,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
