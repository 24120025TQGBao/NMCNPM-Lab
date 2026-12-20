-- PostgreSQL-only acceptance check. Run on a fresh disposable database after
-- backend/tests/fixtures/sprint1-schema.sql, both post-interaction migrations,
-- migrations/202612100004_like_dislike.sql, and tests/sprint3_reactions_rls_fixture.sql.
-- Never run remotely.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi,email) VALUES
  ('11111111-1111-4111-8111-111111111111','A','a@local.test'),
  ('22222222-2222-4222-8222-222222222222','B','b@local.test');
INSERT INTO public.mon_an(ma_mon,ten_mon) VALUES (1,'Local dish');
INSERT INTO public.cong_thuc(ma_ct,ma_mon,ma_nguoi_tao,ten_ct)
  OVERRIDING SYSTEM VALUE VALUES
  (1,1,'11111111-1111-4111-8111-111111111111','Local recipe');
INSERT INTO public.bai_dang(ma_bai,ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai)
  OVERRIDING SYSTEM VALUE VALUES
  (1,'11111111-1111-4111-8111-111111111111','RECIPE',1,'Post','Body','PUBLIC'),
  (2,'11111111-1111-4111-8111-111111111111','RECIPE',1,'Hidden','Body','HIDDEN');

DO $$ BEGIN
  IF has_function_privilege('anon','public.set_post_reaction(bigint,text)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has reaction RPC access';
  END IF;
  IF NOT has_function_privilege('authenticated','public.set_post_reaction(bigint,boolean)','EXECUTE') THEN
    RAISE EXCEPTION 'legacy boolean reaction RPC is unavailable during transition';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $$ BEGIN
  BEGIN
    INSERT INTO public.cam_xuc(ma_nd,ma_bai,loai_cam_xuc)
      VALUES ('22222222-2222-4222-8222-222222222222',1,'LIKE');
    RAISE EXCEPTION 'RLS allowed reaction for another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.cam_xuc(ma_nd,ma_bai,loai_cam_xuc)
      VALUES ('11111111-1111-4111-8111-111111111111',2,'LIKE');
    RAISE EXCEPTION 'RLS allowed reaction on a hidden post';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SELECT public.set_post_reaction(1,'like');
SELECT public.set_post_reaction(1,'like');
DO $$ DECLARE r jsonb; BEGIN
  SELECT public.get_public_post(1) INTO r;
  IF (r->>'like_count')::int <> 1 OR (r->>'dislike_count')::int <> 0
      OR r->>'my_reaction' <> 'like' THEN
    RAISE EXCEPTION 'repeated like was not idempotent: %',r;
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SELECT public.set_post_reaction(1,'dislike');
DO $$ DECLARE r jsonb; BEGIN
  SELECT public.set_post_reaction(1,true) INTO r;
  IF r->>'my_reaction' <> 'like' OR (r->>'like_count')::int <> 1
      OR r ? 'dislike_count' THEN
    RAISE EXCEPTION 'legacy boolean true did not switch DISLIKE to LIKE: %',r;
  END IF;
  SELECT public.set_post_reaction(1,false) INTO r;
  IF r->>'my_reaction' IS NOT NULL OR (r->>'like_count')::int <> 0 THEN
    RAISE EXCEPTION 'legacy boolean false did not clear reaction: %',r;
  END IF;
END $$;
SELECT public.set_post_reaction(1,'dislike');
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
SELECT public.set_post_reaction(1,'dislike');
DO $$ DECLARE r jsonb; BEGIN
  SELECT public.get_public_post(1) INTO r;
  IF (r->>'like_count')::int <> 0 OR (r->>'dislike_count')::int <> 2
      OR r->>'my_reaction' <> 'dislike' THEN
    RAISE EXCEPTION 'reaction switch was not atomic: %',r;
  END IF;
END $$;

SELECT public.set_post_reaction(1,NULL);
DO $$ DECLARE r jsonb; BEGIN
  SELECT public.get_public_post(1) INTO r;
  IF (r->>'like_count')::int <> 0 OR (r->>'dislike_count')::int <> 1
      OR r->>'my_reaction' IS NOT NULL THEN
    RAISE EXCEPTION 'null did not remove reaction: %',r;
  END IF;
END $$;

RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.cam_xuc WHERE ma_nd='11111111-1111-4111-8111-111111111111') <> 0 THEN
    RAISE EXCEPTION 'removed reaction row still exists';
  END IF;
END $$;

ROLLBACK;
