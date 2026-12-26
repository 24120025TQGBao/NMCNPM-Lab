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

NOTIFY pgrst, 'reload schema';

COMMIT;