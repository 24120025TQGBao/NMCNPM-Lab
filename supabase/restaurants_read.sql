BEGIN;

CREATE OR REPLACE FUNCTION public.search_public_restaurants(
    p_dish_id bigint DEFAULT NULL,
    p_q text DEFAULT NULL,
    p_lat double precision DEFAULT NULL,
    p_lng double precision DEFAULT NULL,
    p_radius_m double precision DEFAULT NULL,
    p_price_min numeric DEFAULT NULL,
    p_price_max numeric DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
BEGIN

    -- 1. Validate pagination

    IF p_page IS NULL
        OR p_page NOT BETWEEN 1 AND 1000000
        OR p_limit IS NULL
        OR p_limit NOT BETWEEN 1 AND 50
    THEN
        RAISE EXCEPTION 'Invalid pagination'
            USING ERRCODE = '22023';
    END IF;


    -- 2. Validate dish ID

    IF p_dish_id IS NOT NULL AND p_dish_id <= 0 THEN
        RAISE EXCEPTION 'Invalid dish ID'
            USING ERRCODE = '22023';
    END IF;

    -- Validate restaurant search query

    IF p_q IS NOT NULL
        AND char_length(
            public.normalize_ingredient_name(p_q)
        ) < 2
    THEN
        RAISE EXCEPTION 'Invalid restaurant search query'
            USING ERRCODE = '22023';
    END IF;

    -- 3. Validate coordinates

    IF (p_lat IS NULL) <> (p_lng IS NULL) THEN
        RAISE EXCEPTION 'Both coordinates are required'
            USING ERRCODE = '22023';
    END IF;

    IF p_lat IS NOT NULL
        AND p_lat NOT BETWEEN -90 AND 90
    THEN
        RAISE EXCEPTION 'Invalid latitude'
            USING ERRCODE = '22023';
    END IF;

    IF p_lng IS NOT NULL
        AND p_lng NOT BETWEEN -180 AND 180
    THEN
        RAISE EXCEPTION 'Invalid longitude'
            USING ERRCODE = '22023';
    END IF;


    -- 4. Validate radius

    IF p_radius_m IS NOT NULL AND (
        p_lat IS NULL
        OR p_lng IS NULL
        OR p_radius_m <= 0
        OR p_radius_m >= 'Infinity'::double precision
    ) THEN
        RAISE EXCEPTION 'Invalid radius'
            USING ERRCODE = '22023';
    END IF;


    -- 5. Validate price

    IF p_price_min IS NOT NULL AND (
        p_price_min < 0
        OR p_price_min >= 10000000000
        OR trunc(p_price_min, 2) <> p_price_min
    ) THEN
        RAISE EXCEPTION 'Invalid minimum price'
            USING ERRCODE = '22023';
    END IF;

    IF p_price_max IS NOT NULL AND (
        p_price_max < 0
        OR p_price_max >= 10000000000
        OR trunc(p_price_max, 2) <> p_price_max
    ) THEN
        RAISE EXCEPTION 'Invalid maximum price'
            USING ERRCODE = '22023';
    END IF;

    IF p_price_min IS NOT NULL
        AND p_price_max IS NOT NULL
        AND p_price_min > p_price_max
    THEN
        RAISE EXCEPTION 'Invalid price range'
            USING ERRCODE = '22023';
    END IF;


    -- 6. Query restaurants

    RETURN (
        WITH candidates AS (
            SELECT
                q.ma_quan,
                q.ten_quan,
                q.dia_chi,
                q.vi_do,
                q.kinh_do,
                q.gio_mo_cua,
                q.mo_ta,
                q.trang_thai,
                q.la_du_lieu_mau,
                q.ma_chu_so_huu,
                q.tao_luc,

                menu.gia_ban,

                -- Calculate distance using Haversine

                CASE
                    WHEN p_lat IS NOT NULL
                         AND q.vi_do IS NOT NULL
                         AND q.kinh_do IS NOT NULL THEN
                        6371000 * 2 * asin(
                            sqrt(
                                least(
                                    1::double precision,
                                    greatest(
                                        0::double precision,

                                        power(
                                            sin(
                                                radians(
                                                    q.vi_do::double precision
                                                    - p_lat
                                                ) / 2
                                            ),
                                            2
                                        )

                                        + cos(radians(p_lat))
                                        * cos(
                                            radians(
                                                q.vi_do::double precision
                                            )
                                        )

                                        * power(
                                            sin(
                                                radians(
                                                    q.kinh_do::double precision
                                                    - p_lng
                                                ) / 2
                                            ),
                                            2
                                        )
                                    )
                                )
                            )
                        )
                    ELSE NULL
                END AS distance_m

            FROM public.quan_an q

            LEFT JOIN LATERAL (
                SELECT
                    td.ma_quan,
                    MIN(td.gia_ban) AS gia_ban

                FROM public.thuc_don td

                JOIN public.mon_an m
                    ON m.ma_mon = td.ma_mon

                WHERE td.ma_quan = q.ma_quan

                    AND m.trang_thai = 'ACTIVE'

                    AND (
                        p_dish_id IS NULL
                        OR td.ma_mon = p_dish_id
                    )

                    AND (
                        p_price_min IS NULL
                        OR td.gia_ban >= p_price_min
                    )

                    AND (
                        p_price_max IS NULL
                        OR td.gia_ban <= p_price_max
                    )

                GROUP BY td.ma_quan

            ) menu ON TRUE


            -- Only public restaurants

            WHERE q.trang_thai = 'ACTIVE'
                AND (
                    p_q IS NULL
                    OR strpos(
                        public.normalize_ingredient_name(q.ten_quan),
                        public.normalize_ingredient_name(p_q)
                    ) > 0
                )

                AND (
                    (
                        p_dish_id IS NULL
                        AND p_price_min IS NULL
                        AND p_price_max IS NULL
                    )

                    OR menu.ma_quan IS NOT NULL
                )
        ),


        -- 7. Filter by distance

        filtered AS (
            SELECT *
            FROM candidates c

            WHERE (
                p_radius_m IS NULL
                OR c.distance_m <= p_radius_m
            )
        ),


        -- 8. Sort and paginate

        page_rows AS (
            SELECT *
            FROM filtered

            ORDER BY
                distance_m ASC NULLS LAST,
                ma_quan ASC

            LIMIT p_limit

            OFFSET (p_page - 1) * p_limit
        )


        -- 9. Build API response

        SELECT jsonb_build_object(

            'data',

            coalesce(
                jsonb_agg(

                    jsonb_build_object(
                        'id', p.ma_quan,
                        'name', p.ten_quan,
                        'address', p.dia_chi,

                        'location', jsonb_build_object(
                            'lat', p.vi_do,
                            'lng', p.kinh_do
                        ),

                        'opening_hours', p.gio_mo_cua,
                        'description', p.mo_ta,
                        'status', p.trang_thai,
                        'is_demo', p.la_du_lieu_mau,

                        'owner', jsonb_build_object(
                            'id', p.ma_chu_so_huu
                        ),


                        'rating', jsonb_build_object(
                            'average', r.average,
                            'count', r.review_count
                        ),

                        'created_at', p.tao_luc
                    )


                    -- Include the selected dish's price

                    || CASE
                        WHEN p_dish_id IS NOT NULL THEN
                            jsonb_build_object(
                                'price', p.gia_ban
                            )
                        ELSE '{}'::jsonb
                    END


                    -- Include distance if coordinates exist

                    || CASE
                        WHEN p_lat IS NOT NULL THEN
                            jsonb_build_object(
                                'distance_m',
                                round(p.distance_m::numeric)
                            )
                        ELSE '{}'::jsonb
                    END

                    ORDER BY
                        p.distance_m ASC NULLS LAST,
                        p.ma_quan ASC
                ),

                '[]'::jsonb
            ),


            -- Total before pagination

            'total', (
                SELECT count(*)
                FROM filtered
            )
        )

        FROM page_rows p


        -- 10. Count public reviews

        CROSS JOIN LATERAL (
            SELECT
                round(avg(b.diem_danh_gia::numeric), 1) AS average,
                count(b.diem_danh_gia) AS review_count

            FROM public.bai_dang b

            WHERE b.ma_quan = p.ma_quan
                AND b.loai_bai = 'REVIEW'
                AND b.trang_thai = 'PUBLIC'

        ) r
    );

END;
$function$;


REVOKE ALL ON FUNCTION public.search_public_restaurants(
    bigint,
    text,
    double precision,
    double precision,
    double precision,
    numeric,
    numeric,
    integer,
    integer
) FROM PUBLIC;


GRANT EXECUTE ON FUNCTION public.search_public_restaurants(
    bigint,
    text,
    double precision,
    double precision,
    double precision,
    numeric,
    numeric,
    integer,
    integer
) TO anon, authenticated;


CREATE OR REPLACE FUNCTION public.get_public_restaurant(
    p_id bigint
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$

    SELECT jsonb_build_object(
        'id', q.ma_quan,
        'name', q.ten_quan,
        'address', q.dia_chi,

        'location', jsonb_build_object(
            'lat', q.vi_do,
            'lng', q.kinh_do
        ),

        'opening_hours', q.gio_mo_cua,
        'description', q.mo_ta,
        'status', q.trang_thai,
        'is_demo', q.la_du_lieu_mau,

        'owner', jsonb_build_object(
            'id', q.ma_chu_so_huu
        ),

        'rating', jsonb_build_object(
            'average', r.average,
            'count', r.review_count
        ),

        'created_at', q.tao_luc,
        'menu', menu.items
    )

    FROM public.quan_an q

    CROSS JOIN LATERAL (
        SELECT
            round(avg(b.diem_danh_gia::numeric), 1) AS average,
            count(b.diem_danh_gia) AS review_count

        FROM public.bai_dang b

        WHERE b.ma_quan = q.ma_quan
          AND b.loai_bai = 'REVIEW'
          AND b.trang_thai = 'PUBLIC'
    ) r

    CROSS JOIN LATERAL (
        SELECT coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'dish', jsonb_build_object(
                        'id', m.ma_mon,
                        'name', m.ten_mon
                    ),
                    'price', td.gia_ban,
                    'updated_at', td.cap_nhat_luc
                )
                ORDER BY m.ma_mon
            ),
            '[]'::jsonb
        ) AS items

        FROM public.thuc_don td

        JOIN public.mon_an m
            ON m.ma_mon = td.ma_mon

        WHERE td.ma_quan = q.ma_quan
          AND m.trang_thai = 'ACTIVE'
    ) menu

    WHERE q.ma_quan = p_id
      AND q.trang_thai = 'ACTIVE';

$function$;


REVOKE ALL ON FUNCTION public.get_public_restaurant(
    bigint
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_restaurant(
    bigint
) TO anon, authenticated;

COMMIT;
