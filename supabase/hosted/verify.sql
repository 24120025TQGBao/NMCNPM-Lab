-- Read-only contract verification for the hosted Sprint 3 + Sprint 4 schema.
-- No user data is returned and no write RPC is called.
BEGIN READ ONLY;
DO $$
DECLARE
  signature text;
  field text;
  item jsonb;
  post_id bigint;
  feed jsonb;
  detail jsonb;
  comments jsonb;
BEGIN
  IF NOT has_schema_privilege('service_role', 'public', 'USAGE')
     OR NOT has_table_privilege('service_role', 'public.thuoc_tinh_mon', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.thuoc_tinh_mon', 'ma_tt', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.thuoc_tinh_mon', 'nhom_tt', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.thuoc_tinh_mon', 'gia_tri', 'SELECT') THEN
    RAISE EXCEPTION 'Missing service_role dish attribute read privileges (202612130001/202612260003)';
  END IF;

  -- Sprint 3 & Sprint 4 RPCs
  FOREACH signature IN ARRAY ARRAY[
    'public.get_public_posts(integer,integer)',
    'public.get_public_post(bigint)',
    'public.get_public_post_comments(bigint,integer,integer)',
    'public.create_post_comment(bigint,text)',
    'public.create_post_comment(bigint,text,bigint)',
    'public.set_post_reaction(bigint,boolean)',
    'public.set_post_reaction(bigint,text)',
    'public.resolve_report(bigint,text,text)',
    'public.match_dishes_v2(bigint[],boolean,integer,integer,bigint[])',
    'public.create_post_with_recipe(bigint,text,text,jsonb,jsonb,jsonb)',
    'public.search_public_restaurants(bigint,text,double precision,double precision,double precision,numeric,numeric,integer,integer)',
    'public.get_public_restaurant(bigint)',
    -- BE25 (20261221000200, 20261221000300)
    'public.search_public_posts(text,text,integer,integer)',
    'public.update_post_comment(bigint,bigint,text)',
    'public.delete_post_comment(bigint,bigint)',
    -- BE21 & BE23 (20261222000100, 20261222000200)
    'public.find_duplicate_restaurants(double precision,double precision,text,bigint,double precision,real)',
    'public.get_restaurant_ratings(bigint[])',
    'public.get_public_reviews(bigint,integer,integer)',
    'public.get_public_review(bigint)',
    'public.create_review_post(bigint,integer,text,text,bigint,numeric)',
    -- BE24 (20261222000300)
    'public.update_post_with_recipe(bigint,bigint,text,text,jsonb,jsonb)',
    'public.update_review_post(bigint,bigint,integer,text,text,bigint,numeric)',
    'public.get_recipe_draft(bigint)',
    'public.list_recipe_drafts(integer,integer)',
    'public.create_recipe_draft(jsonb)',
    'public.update_recipe_draft(bigint,jsonb)',
    'public.delete_recipe_draft(bigint)',
    'public.publish_recipe_draft(bigint)',
    -- S46 (202612260001)
    'app_private.match_recipe_is_public(bigint)',
    -- FS03 (202612260004)
    'public.attach_post_media(bigint,jsonb)',
    'app_private.valid_storage_object_path(text,uuid,boolean)',
    'app_private.storage_path_matches_type(text,text)',
    'app_private.can_read_post_media_object(text)'
  ] LOOP
    IF to_regprocedure(signature) IS NULL THEN
      RAISE EXCEPTION 'Missing RPC: %', signature;
    END IF;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.get_public_posts(integer,integer)',
    'public.get_public_post(bigint)',
    'public.get_public_post_comments(bigint,integer,integer)',
    'public.search_public_restaurants(bigint,text,double precision,double precision,double precision,numeric,numeric,integer,integer)',
    'public.get_public_restaurant(bigint)',
    'public.search_public_posts(text,text,integer,integer)',
    'public.get_restaurant_ratings(bigint[])',
    'public.get_public_reviews(bigint,integer,integer)',
    'public.get_public_review(bigint)'
  ] LOOP
    IF NOT has_function_privilege('anon', signature, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Missing read grant: %', signature;
    END IF;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.create_post_with_recipe(bigint,text,text,jsonb,jsonb,jsonb)',
    'public.attach_post_media(bigint,jsonb)',
    'public.create_post_comment(bigint,text)',
    'public.create_post_comment(bigint,text,bigint)',
    'public.update_post_comment(bigint,bigint,text)',
    'public.delete_post_comment(bigint,bigint)',
    'public.find_duplicate_restaurants(double precision,double precision,text,bigint,double precision,real)',
    'public.create_review_post(bigint,integer,text,text,bigint,numeric)',
    'public.update_post_with_recipe(bigint,bigint,text,text,jsonb,jsonb)',
    'public.update_review_post(bigint,bigint,integer,text,text,bigint,numeric)',
    'public.get_recipe_draft(bigint)',
    'public.list_recipe_drafts(integer,integer)',
    'public.create_recipe_draft(jsonb)',
    'public.update_recipe_draft(bigint,jsonb)',
    'public.delete_recipe_draft(bigint)',
    'public.publish_recipe_draft(bigint)'
  ] LOOP
    IF has_function_privilege('anon', signature, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Incorrect authenticated-only grant: %', signature;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.create_post_comment(bigint,text,bigint)'::regprocedure
      AND pronargdefaults <> 0
  ) THEN
    RAISE EXCEPTION 'Reply overload must require an explicit parent argument';
  END IF;

  -- DB18 columns & constraints
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'quan_an' AND column_name = 'la_du_lieu_mau'
  ) THEN
    RAISE EXCEPTION 'Missing DB18 restaurant columns (202612150001)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bai_dang' AND column_name = 'diem_danh_gia'
  ) THEN
    RAISE EXCEPTION 'Missing DB18 review score column (202612170002)';
  END IF;

  IF NOT (
    SELECT count(*) = 2 AND bool_and(is_nullable = 'YES')
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bai_dang' AND column_name IN ('tieu_de', 'noi_dung')
  ) THEN
    RAISE EXCEPTION 'Expected bai_dang.tieu_de and noi_dung to be nullable for drafts (202612200001)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cam_xuc' AND column_name = 'loai_cam_xuc'
  ) THEN
    RAISE EXCEPTION 'Expected like-only cam_xuc schema without loai_cam_xuc (20261220104123)';
  END IF;

  -- S50 restrictive SELECT policy on bai_dang
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'bai_dang'
      AND policyname = 's50_review_active_restaurant_select'
      AND permissive = 'RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'Missing S50 restrictive review policy (202612260002)';
  END IF;

  -- FS03 attachment path trigger on tep_dinh_kem
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'tep_dinh_kem'
      AND t.tgname = 'trg_validate_attachment_storage_path'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'Missing FS03 attachment path guard trigger (202612260004)';
  END IF;

  feed := public.get_public_posts(1, 50);
  IF feed IS NULL OR jsonb_typeof(feed->'data') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid feed envelope';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(feed->'data') LOOP
    post_id := (item->>'id')::bigint;
    detail := public.get_public_post(post_id);
    FOREACH field IN ARRAY ARRAY['like_count','comment_count','share_count'] LOOP
      IF jsonb_typeof(item->field) IS DISTINCT FROM 'number'
         OR jsonb_typeof(detail->field) IS DISTINCT FROM 'number'
         OR (item->>field)::numeric < 0 OR (detail->>field)::numeric < 0 THEN
        RAISE EXCEPTION 'Missing or invalid post count: %', field;
      END IF;
    END LOOP;
    comments := public.get_public_post_comments(post_id, 1, 1);
    IF jsonb_typeof(comments->'data') IS DISTINCT FROM 'array'
       OR jsonb_typeof(comments->'total') IS DISTINCT FROM 'number'
       OR (detail->>'comment_count')::bigint <> (comments->>'total')::bigint THEN
      RAISE EXCEPTION 'Comment reader/count mismatch';
    END IF;
  END LOOP;
  IF jsonb_array_length(feed->'data') = 0 THEN
    RAISE NOTICE 'No public recipe posts: RPC/grants/schema checked; row count assertions skipped';
  END IF;
END;
$$;
COMMIT;
