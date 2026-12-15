-- Execute only on a disposable local database, after secure_post_recipe_rpc.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass
                 AND tgname='on_auth_user_created' AND NOT tgisinternal) THEN
    CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.create_user_profile();
  END IF;
END $$;
SELECT gen_random_uuid() AS test_uid \gset
SELECT ma_mon AS test_dish FROM public.mon_an WHERE trang_thai='ACTIVE' ORDER BY ma_mon LIMIT 1 \gset
SELECT ma_nl AS test_ingredient FROM public.nguyen_lieu ORDER BY ma_nl LIMIT 1 \gset
SELECT set_config('test.uid', :'test_uid', true);
SELECT set_config('test.dish', :'test_dish', true);
SELECT set_config('test.ingredient', :'test_ingredient', true);
SET LOCAL ROLE supabase_auth_admin;
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
VALUES (:'test_uid','00000000-0000-0000-0000-000000000000',
  'authenticated','authenticated','s3-secure-post@example.invalid','x',now(),now(),now());
RESET ROLE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.nguoi_dung WHERE ma_nd=current_setting('test.uid')::uuid) THEN
    RAISE EXCEPTION 'Signup trigger did not create profile';
  END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'test_uid', true);
DO $$
DECLARE dish_id bigint := current_setting('test.dish')::bigint;
BEGIN
  BEGIN
    PERFORM public.create_post_with_recipe(dish_id,'Missing primary',NULL,
      '[]'::jsonb,'[{"content":"Cook"}]'::jsonb);
    RAISE EXCEPTION 'RPC accepted recipe without PRIMARY';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ERR_PRIMARY_INGREDIENT_REQUIRED' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.create_post_with_recipe(dish_id,'Invalid role',NULL,
      jsonb_build_array(jsonb_build_object('ingredient_id',current_setting('test.ingredient')::bigint,'role','INVALID')),
      '[{"content":"Cook"}]'::jsonb);
    RAISE EXCEPTION 'RPC accepted invalid role';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ERR_INGREDIENT_ROLE_INVALID' THEN RAISE; END IF;
  END;
  IF public.create_post_with_recipe(dish_id,'Valid primary',NULL,
      jsonb_build_array(jsonb_build_object('ingredient_id',current_setting('test.ingredient')::bigint,'role','PRIMARY')),
      '[{"content":"Cook"}]'::jsonb) IS NULL THEN
    RAISE EXCEPTION 'RPC rejected valid recipe';
  END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF has_function_privilege('anon','public.create_user_profile()','EXECUTE') OR
     has_function_privilege('authenticated','public.create_user_profile()','EXECUTE') THEN
    RAISE EXCEPTION 'Trigger-only function still has direct EXECUTE grant';
  END IF;
END $$;
ROLLBACK;
