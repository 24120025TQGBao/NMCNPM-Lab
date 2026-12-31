-- KAN-321 / S50: Prevent interactions, reports, and public attachment/comment reads
-- on REVIEW posts whose restaurant is HIDDEN or DELETED.
BEGIN;

DO $migration$
DECLARE
    v_signature text;
    v_old_definition text;
    v_new_definition text;
BEGIN
    FOREACH v_signature IN ARRAY ARRAY[
        'public.set_post_reaction(bigint,boolean)',
        'public.create_post_comment(bigint,text)',
        'public.create_post_comment(bigint,text,bigint)',
        'public.share_public_post(bigint)'
    ]
    LOOP
        SELECT pg_get_functiondef(v_signature::regprocedure)
        INTO v_old_definition;

        IF position('b.loai_bai <> ''REVIEW''' IN v_old_definition) > 0 THEN
            CONTINUE;
        END IF;

        v_new_definition := regexp_replace(
            v_old_definition,

            $pattern$PERFORM\s+1\s+FROM\s+public\.bai_dang\s+WHERE\s+ma_bai\s*=\s*p_post_id\s+AND\s+trang_thai\s*=\s*'PUBLIC'\s+FOR\s+UPDATE\s*;$pattern$,

            $replacement$
            PERFORM 1
            FROM public.bai_dang b
            WHERE b.ma_bai = p_post_id
              AND b.trang_thai = 'PUBLIC'
              AND (
                  b.loai_bai <> 'REVIEW'
                  OR EXISTS (
                      SELECT 1
                      FROM public.quan_an q
                      WHERE q.ma_quan = b.ma_quan
                        AND q.trang_thai = 'ACTIVE'
                      FOR SHARE
                  )
              )
            FOR UPDATE OF b;
            $replacement$,

            'i'
        );

        IF v_new_definition = v_old_definition THEN
            RAISE EXCEPTION
                'Cannot patch function: %', v_signature;
        END IF;

        EXECUTE v_new_definition;

        RAISE NOTICE 'Updated: %', v_signature;
    END LOOP;
END;
$migration$;

-- Keep RLS helpers aligned with REVIEW visibility: a PUBLIC REVIEW is only
-- publicly visible while its restaurant is ACTIVE.
CREATE OR REPLACE FUNCTION app_private.public_post(id bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.bai_dang b
    WHERE b.ma_bai = id
      AND b.trang_thai = 'PUBLIC'
      AND (
        b.loai_bai <> 'REVIEW'
        OR EXISTS (
          SELECT 1
          FROM public.quan_an q
          WHERE q.ma_quan = b.ma_quan
            AND q.trang_thai = 'ACTIVE'
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION app_private.read_attachment(post_id bigint, comment_id bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT app_private.is_admin() OR EXISTS (
    SELECT 1
    FROM public.bai_dang p
    WHERE p.ma_bai = post_id
      AND (
        app_private.public_post(p.ma_bai)
        OR (app_private.active_user() AND p.ma_tac_gia = auth.uid())
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.binh_luan c
    WHERE c.ma_bl = comment_id
      AND (
        (c.trang_thai = 'PUBLIC' AND app_private.public_post(c.ma_bai))
        OR (app_private.active_user() AND c.ma_tac_gia = auth.uid())
      )
  );
$function$;

-- Restrict non-owner / non-admin SELECT on bai_dang for REVIEW posts of
-- HIDDEN or DELETED restaurants so POST /api/reports returns 404 NOT_FOUND.
DROP POLICY IF EXISTS "s50_review_active_restaurant_select" ON public.bai_dang;
CREATE POLICY "s50_review_active_restaurant_select"
  ON public.bai_dang
  AS RESTRICTIVE
  FOR SELECT
  TO anon, authenticated
  USING (
    loai_bai <> 'REVIEW'
    OR (app_private.active_user() AND ma_tac_gia = auth.uid())
    OR app_private.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.quan_an q
      WHERE q.ma_quan = bai_dang.ma_quan
        AND q.trang_thai = 'ACTIVE'
    )
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
