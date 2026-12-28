BEGIN;

CREATE OR REPLACE FUNCTION public.search_ingredients(
    p_search text DEFAULT ''::text,
    p_limit integer DEFAULT 20
)
RETURNS TABLE(
    ma_nl bigint,
    ten_nl text
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$

    WITH search_input AS (
        SELECT public.normalize_ingredient_name(
            coalesce(p_search, '')
        ) AS search_term
    ),

    search_pattern AS (
        SELECT
            search_term,
            replace(
                replace(
                    replace(
                        search_term,
                        chr(92),
                        chr(92) || chr(92)
                    ),
                    '%',
                    chr(92) || '%'
                ),
                '_',
                chr(92) || '_'
            ) AS escaped_term
        FROM search_input
    ),

    matched_ingredients AS (
        SELECT
            a.ma_nl,
            MIN(
                CASE
                    WHEN a.ten_khong_dau = s.search_term
                        THEN 1

                    WHEN a.ten_khong_dau LIKE
                        s.escaped_term || '%'
                        ESCAPE E'\\'
                        THEN 2

                    ELSE 3
                END
            ) AS match_rank

        FROM public.nguyen_lieu_dong_nghia a
        CROSS JOIN search_pattern s

        WHERE a.ten_khong_dau LIKE
            '%' || s.escaped_term || '%'
            ESCAPE E'\\'

        GROUP BY a.ma_nl
    )

    SELECT
        n.ma_nl,
        n.ten_nl

    FROM public.nguyen_lieu n

    JOIN matched_ingredients m
        ON n.ma_nl = m.ma_nl

    ORDER BY
        m.match_rank ASC,
        n.ten_khong_dau =
            public.normalize_ingredient_name(p_search) DESC,
        n.ten_nl,
        n.ma_nl

    LIMIT least(
        greatest(coalesce(p_limit, 20), 1),
        100
    );

$function$;

COMMIT;
