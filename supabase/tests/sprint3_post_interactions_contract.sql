-- Read-only check for the Sprint 3 chain and its Like-only follow-up.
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
  count_fields text[] := ARRAY['like_count','comment_count','share_count'];
  supports_dislike boolean;
BEGIN
  FOREACH signature IN ARRAY ARRAY[
    'public.get_public_posts(integer,integer)',
    'public.get_public_post(bigint)',
    'public.get_public_post_comments(bigint,integer,integer)',
    'public.create_post_comment(bigint,text)',
    'public.create_post_comment(bigint,text,bigint)'
  ] LOOP
    IF to_regprocedure(signature) IS NULL THEN
      RAISE EXCEPTION 'Sprint 3 missing RPC: %', signature;
    END IF;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.get_public_posts(integer,integer)',
    'public.get_public_post(bigint)',
    'public.get_public_post_comments(bigint,integer,integer)'
  ] LOOP
    IF NOT has_function_privilege('anon', signature, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Sprint 3 missing read grant: %', signature;
    END IF;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.create_post_comment(bigint,text)',
    'public.create_post_comment(bigint,text,bigint)'
  ] LOOP
    IF has_function_privilege('anon', signature, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Sprint 3 incorrect comment write grant: %', signature;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.create_post_comment(bigint,text,bigint)'::regprocedure
      AND pronargdefaults <> 0
  ) THEN
    RAISE EXCEPTION 'Sprint 3 reply overload must require an explicit parent argument';
  END IF;

  IF NOT has_schema_privilege('service_role', 'public', 'USAGE')
     OR NOT has_column_privilege('service_role', 'public.thuoc_tinh_mon', 'nhom_tt', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.thuoc_tinh_mon', 'gia_tri', 'SELECT') THEN
    RAISE EXCEPTION 'Missing service_role category read privileges';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.cam_xuc'::regclass
      AND attname = 'loai_cam_xuc' AND NOT attisdropped
  ) INTO supports_dislike;
  IF supports_dislike THEN
    count_fields := array_append(count_fields, 'dislike_count');
  END IF;

  feed := public.get_public_posts(1, 50);
  IF feed IS NULL OR jsonb_typeof(feed->'data') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Sprint 3 invalid feed envelope';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(feed->'data') LOOP
    post_id := (item->>'id')::bigint;
    detail := public.get_public_post(post_id);
    IF NOT supports_dislike AND (item ? 'dislike_count' OR detail ? 'dislike_count') THEN
      RAISE EXCEPTION 'Like-only feed/detail must omit dislike_count';
    END IF;
    FOREACH field IN ARRAY count_fields LOOP
      IF jsonb_typeof(item->field) IS DISTINCT FROM 'number'
         OR jsonb_typeof(detail->field) IS DISTINCT FROM 'number'
         OR (item->>field)::numeric < 0 OR (detail->>field)::numeric < 0 THEN
        RAISE EXCEPTION 'Sprint 3 missing or invalid post count: %', field;
      END IF;
    END LOOP;
    comments := public.get_public_post_comments(post_id, 1, 1);
    IF jsonb_typeof(comments->'data') IS DISTINCT FROM 'array'
       OR jsonb_typeof(comments->'total') IS DISTINCT FROM 'number'
       OR (detail->>'comment_count')::bigint <> (comments->>'total')::bigint THEN
      RAISE EXCEPTION 'Sprint 3 comment reader/count mismatch';
    END IF;
  END LOOP;
  IF jsonb_array_length(feed->'data') = 0 THEN
    RAISE NOTICE 'No public recipe posts: RPC/grants checked; row count assertions skipped';
  END IF;
END;
$$;
COMMIT;
