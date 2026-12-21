-- BE22 / KAN-304: integration tests
-- for public restaurant read RPCs.
-- Requires functions from restaurants_read.sql.
-- Uses existing database rows and temporary test fixtures.
-- Test fixtures are rolled back at the end.
BEGIN;

-- 1. List without filters: data, total, ordering, uniqueness.
DO $test$
DECLARE
    result jsonb;
    expected_total bigint;
    actual_total bigint;
    unique_total bigint;
    actual_rows bigint;
    ordered_ids bigint[];
    sorted_ids bigint[];
BEGIN
    result := public.search_public_restaurants(p_limit => 50);
    SELECT count(*) INTO expected_total
    FROM public.quan_an WHERE trang_thai = 'ACTIVE';

    IF jsonb_typeof(result->'data') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'FAIL list: data is not an array';
    END IF;
    IF (result->>'total')::bigint IS DISTINCT FROM expected_total THEN
        RAISE EXCEPTION 'FAIL list: total % != active count %', result->>'total', expected_total;
    END IF;

    SELECT count(*), count(DISTINCT (v.item->>'id')::bigint),
           array_agg((v.item->>'id')::bigint ORDER BY v.ordinality)
    INTO actual_rows, unique_total, ordered_ids
    FROM jsonb_array_elements(result->'data') WITH ORDINALITY AS v(item, ordinality);

    IF actual_rows IS DISTINCT FROM expected_total OR unique_total IS DISTINCT FROM actual_rows THEN
        RAISE EXCEPTION 'FAIL list: rows %, unique %, expected %', actual_rows, unique_total, expected_total;
    END IF;

    SELECT array_agg(ma_quan ORDER BY ma_quan) INTO sorted_ids
    FROM public.quan_an WHERE trang_thai = 'ACTIVE';
    IF ordered_ids IS DISTINCT FROM sorted_ids THEN
        RAISE EXCEPTION 'FAIL list: without coordinates, results must be ordered by ma_quan';
    END IF;
    RAISE NOTICE 'PASS 01: default list, total, unique IDs, stable ordering';
END;
$test$;

-- 2. Pagination (including total before pagination).
DO $test$
DECLARE
    result jsonb;
    expected_total bigint;
    expected_ids bigint[];
    actual_ids bigint[];
BEGIN
    result := public.search_public_restaurants(p_page => 2, p_limit => 3);
    SELECT count(*) INTO expected_total
    FROM public.quan_an WHERE trang_thai = 'ACTIVE';
    SELECT array_agg(ma_quan ORDER BY ma_quan) INTO expected_ids
    FROM (
        SELECT ma_quan FROM public.quan_an
        WHERE trang_thai = 'ACTIVE'
        ORDER BY ma_quan LIMIT 3 OFFSET 3
    ) s;
    SELECT array_agg((v.item->>'id')::bigint ORDER BY v.ordinality)
    INTO actual_ids
    FROM jsonb_array_elements(result->'data') WITH ORDINALITY AS v(item, ordinality);
    IF (result->>'total')::bigint IS DISTINCT FROM expected_total
       OR actual_ids IS DISTINCT FROM expected_ids THEN
        RAISE EXCEPTION 'FAIL pagination: total %, items %', result->>'total', actual_ids;
    END IF;
    RAISE NOTICE 'PASS 02: page 2, limit 3, total before pagination';
END;
$test$;

-- 3. Filter by dish, price without dish, and both together.
DO $test$
DECLARE
    sample_dish bigint;
    sample_price numeric;
    sample_restaurant bigint;
    result jsonb;
    expected_total bigint;
    item jsonb;
BEGIN
    SELECT td.ma_mon, td.gia_ban, q.ma_quan
    INTO sample_dish, sample_price, sample_restaurant
    FROM public.thuc_don td
    JOIN public.quan_an q ON q.ma_quan = td.ma_quan
    JOIN public.mon_an m ON m.ma_mon = td.ma_mon
    WHERE q.trang_thai = 'ACTIVE' AND m.trang_thai = 'ACTIVE'
    ORDER BY q.ma_quan, td.ma_mon LIMIT 1;
    IF sample_dish IS NULL THEN
        RAISE EXCEPTION 'Test fixture unavailable: need at least one ACTIVE dish in an ACTIVE restaurant';
    END IF;

    result := public.search_public_restaurants(p_dish_id => sample_dish, p_limit => 50);
    SELECT count(*) INTO expected_total
    FROM public.thuc_don td
    JOIN public.quan_an q ON q.ma_quan = td.ma_quan
    JOIN public.mon_an m ON m.ma_mon = td.ma_mon
    WHERE q.trang_thai = 'ACTIVE' AND m.trang_thai = 'ACTIVE'
      AND td.ma_mon = sample_dish;
    IF (result->>'total')::bigint IS DISTINCT FROM expected_total THEN
        RAISE EXCEPTION 'FAIL dish filter: total % expected %', result->>'total', expected_total;
    END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(result->'data') LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.thuc_don td
            WHERE td.ma_quan = (item->>'id')::bigint
              AND td.ma_mon = sample_dish
              AND td.gia_ban = (item->>'price')::numeric
        ) THEN
            RAISE EXCEPTION 'FAIL dish filter: wrong dish price or restaurant %', item->>'id';
        END IF;
    END LOOP;
    RAISE NOTICE 'PASS 03: dish filter, selected-dish price';

    result := public.search_public_restaurants(
        p_price_min => sample_price, p_price_max => sample_price, p_limit => 50
    );
    SELECT count(DISTINCT q.ma_quan) INTO expected_total
    FROM public.quan_an q
    JOIN public.thuc_don td ON td.ma_quan = q.ma_quan
    JOIN public.mon_an m ON m.ma_mon = td.ma_mon
    WHERE q.trang_thai = 'ACTIVE' AND m.trang_thai = 'ACTIVE'
      AND td.gia_ban = sample_price;
    IF (result->>'total')::bigint IS DISTINCT FROM expected_total THEN
        RAISE EXCEPTION 'FAIL price without dish: total % expected %', result->>'total', expected_total;
    END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(result->'data') LOOP
        IF item ? 'price' OR NOT EXISTS (
            SELECT 1 FROM public.thuc_don td
            JOIN public.mon_an m ON m.ma_mon = td.ma_mon
            WHERE td.ma_quan = (item->>'id')::bigint
              AND td.gia_ban = sample_price AND m.trang_thai = 'ACTIVE'
        ) THEN
            RAISE EXCEPTION 'FAIL price without dish: mismatched restaurant or price field';
        END IF;
    END LOOP;
    RAISE NOTICE 'PASS 04: price range without dish_id, no duplicate restaurant';

    result := public.search_public_restaurants(
        p_dish_id => sample_dish, p_price_min => sample_price,
        p_price_max => sample_price, p_limit => 50
    );
    IF NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(result->'data') AS elem(value)
        WHERE (elem.value->>'id')::bigint = sample_restaurant
          AND (elem.value->>'price')::numeric = sample_price
    ) THEN
        RAISE EXCEPTION 'FAIL AND filters: known matching restaurant missing';
    END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(result->'data') LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.thuc_don td
            WHERE td.ma_quan = (item->>'id')::bigint AND td.ma_mon = sample_dish
              AND td.gia_ban = sample_price
        ) THEN
            RAISE EXCEPTION 'FAIL AND filters: dish and price do not match the same menu item';
        END IF;
    END LOOP;
    RAISE NOTICE 'PASS 05: dish AND price on the same menu item';
END;
$test$;

-- 4. Haversine distance and radius when there are located active restaurants.
DO $test$
DECLARE
    sample_id bigint;
    lat double precision;
    lng double precision;
    result jsonb;
    item jsonb;
BEGIN
    SELECT ma_quan, vi_do::double precision, kinh_do::double precision
    INTO sample_id, lat, lng
    FROM public.quan_an
    WHERE trang_thai = 'ACTIVE' AND vi_do IS NOT NULL AND kinh_do IS NOT NULL
    ORDER BY ma_quan LIMIT 1;
    IF sample_id IS NULL THEN
        RAISE NOTICE 'SKIP 06: no active restaurant with both coordinates';
    ELSE
        result := public.search_public_restaurants(
            p_lat => lat, p_lng => lng, p_radius_m => 1000, p_limit => 50
        );
        IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(result->'data') AS elem(value)
            WHERE (elem.value->>'id')::bigint = sample_id AND (elem.value->>'distance_m')::numeric = 0
        ) THEN
            RAISE EXCEPTION 'FAIL distance: origin restaurant must be present at distance 0';
        END IF;
        FOR item IN SELECT value FROM jsonb_array_elements(result->'data') LOOP
            IF (item->>'distance_m')::numeric > 1000 THEN
                RAISE EXCEPTION 'FAIL radius: restaurant outside radius was returned';
            END IF;
        END LOOP;
        RAISE NOTICE 'PASS 06: radius filter and Haversine zero-distance';
    END IF;
END;
$test$;

-- 5. Detail: correct ID, ACTIVE menu only, prices, review rating, 404-equivalent null.
DO $test$
DECLARE
    sample_id bigint;
    detail jsonb;
    expected_menu_count bigint;
    expected_average numeric;
    expected_count bigint;
    item jsonb;
BEGIN
    SELECT ma_quan INTO sample_id FROM public.quan_an
    WHERE trang_thai = 'ACTIVE' ORDER BY ma_quan LIMIT 1;
    IF sample_id IS NULL THEN
        RAISE EXCEPTION 'Test fixture unavailable: need one ACTIVE restaurant';
    END IF;
    detail := public.get_public_restaurant(sample_id);
    IF detail IS NULL OR (detail->>'id')::bigint IS DISTINCT FROM sample_id THEN
        RAISE EXCEPTION 'FAIL detail: missing or wrong restaurant ID';
    END IF;
    IF jsonb_typeof(detail->'menu') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'FAIL detail: menu is not an array';
    END IF;

    SELECT count(*) INTO expected_menu_count
    FROM public.thuc_don td JOIN public.mon_an m ON m.ma_mon = td.ma_mon
    WHERE td.ma_quan = sample_id AND m.trang_thai = 'ACTIVE';
    IF jsonb_array_length(detail->'menu') IS DISTINCT FROM expected_menu_count THEN
        RAISE EXCEPTION 'FAIL detail menu: length % expected %', jsonb_array_length(detail->'menu'), expected_menu_count;
    END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(detail->'menu') LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.thuc_don td JOIN public.mon_an m ON m.ma_mon = td.ma_mon
            WHERE td.ma_quan = sample_id AND td.ma_mon = (item#>>'{dish,id}')::bigint
              AND td.gia_ban = (item->>'price')::numeric AND m.trang_thai = 'ACTIVE'
        ) THEN
            RAISE EXCEPTION 'FAIL detail menu: non-ACTIVE or wrong menu item';
        END IF;
    END LOOP;
    RAISE NOTICE 'PASS 07: detail ID and ACTIVE menu with correct prices';

    SELECT round(avg(b.diem_danh_gia::numeric),1), count(*)
    INTO expected_average, expected_count
    FROM public.bai_dang b
    WHERE b.ma_quan = sample_id AND b.loai_bai = 'REVIEW' AND b.trang_thai = 'PUBLIC' AND b.diem_danh_gia IS NOT NULL;
    IF (detail#>>'{rating,average}')::numeric IS DISTINCT FROM expected_average
       OR (detail#>>'{rating,count}')::bigint IS DISTINCT FROM expected_count THEN
        RAISE EXCEPTION 'FAIL detail rating: got % expected avg % count %', detail->'rating', expected_average, expected_count;
    END IF;
    RAISE NOTICE 'PASS 08: detail rating AVG/COUNT of PUBLIC REVIEW';

    IF public.get_public_restaurant(-1) IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL detail: nonexistent ID must return NULL';
    END IF;
    RAISE NOTICE 'PASS 09: nonexistent restaurant returns NULL (backend maps to 404)';
END;
$test$;

-- 6. Input validation returns SQLSTATE 22023.
DO $test$
DECLARE
    ok boolean;
BEGIN
    ok := false;
    BEGIN PERFORM public.search_public_restaurants(p_page => 0);
    EXCEPTION WHEN SQLSTATE '22023' THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL validation: page 0'; END IF;

    ok := false;
    BEGIN PERFORM public.search_public_restaurants(p_lat => 10.78);
    EXCEPTION WHEN SQLSTATE '22023' THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL validation: latitude only'; END IF;

    ok := false;
    BEGIN PERFORM public.search_public_restaurants(p_price_min => 60000, p_price_max => 30000);
    EXCEPTION WHEN SQLSTATE '22023' THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL validation: reversed price range'; END IF;

    ok := false;
    BEGIN PERFORM public.search_public_restaurants(p_price_min => -1);
    EXCEPTION WHEN SQLSTATE '22023' THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL validation: negative price'; END IF;

    ok := false;
    BEGIN PERFORM public.search_public_restaurants(p_radius_m => 1000);
    EXCEPTION WHEN SQLSTATE '22023' THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL validation: radius without coordinates'; END IF;

    RAISE NOTICE 'PASS 10: invalid input raises SQLSTATE 22023';
END;
$test$;

-- 7. Public RPC access with anon role (RLS still applies).
SET LOCAL ROLE anon;
DO $test$
DECLARE
    result jsonb;
    first_id bigint;
    detail jsonb;
BEGIN
    result := public.search_public_restaurants(p_limit => 1);
    IF result IS NULL OR jsonb_typeof(result->'data') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'FAIL anon access: list RPC';
    END IF;
    first_id := (result->'data'->0->>'id')::bigint;
    IF first_id IS NOT NULL THEN
        detail := public.get_public_restaurant(first_id);
        IF detail IS NULL OR (detail->>'id')::bigint IS DISTINCT FROM first_id THEN
            RAISE EXCEPTION 'FAIL anon access: detail RPC';
        END IF;
    END IF;
    RAISE NOTICE 'PASS 11: anon EXECUTE access and public RLS';
END;
$test$;
RESET ROLE;

SELECT 'BE22 SQL INTEGRATION TESTS PASSED (see PASS notices above)' AS result;
ROLLBACK;

-- Regression: PUBLIC reviews with NULL rating
-- must not contribute to either rating.average
-- or rating.count.

DO $test$
DECLARE
    sample_id bigint;
    author_id uuid;

    result jsonb;
    detail jsonb;
    list_item jsonb;

    expected_average numeric;
    expected_count bigint;
BEGIN
    -- Tự động lấy quán ACTIVE và ID chủ quán.
    SELECT ma_quan, ma_chu_so_huu
    INTO sample_id, author_id
    FROM public.quan_an
    WHERE trang_thai = 'ACTIVE'
    ORDER BY ma_quan
    LIMIT 1;

    IF sample_id IS NULL THEN
        RAISE EXCEPTION
            'Test fixture unavailable: need one ACTIVE restaurant';
    END IF;

    -- Tạo hai review tạm thời.
    INSERT INTO public.bai_dang (
        ma_tac_gia,
        loai_bai,
        ma_quan,
        tieu_de,
        noi_dung,
        trang_thai,
        diem_danh_gia
    )
    VALUES
        (
            author_id,
            'REVIEW',
            sample_id,
            'BE22 rating fixture',
            'Review with a valid rating',
            'PUBLIC',
            4
        ),
        (
            author_id,
            'REVIEW',
            sample_id,
            'BE22 NULL rating fixture',
            'Review without a rating',
            'PUBLIC',
            NULL
        );

    -- Tính kết quả mong đợi.
    SELECT
        round(avg(b.diem_danh_gia::numeric), 1),
        count(*)
    INTO expected_average, expected_count
    FROM public.bai_dang b
    WHERE b.ma_quan = sample_id
        AND b.loai_bai = 'REVIEW'
        AND b.trang_thai = 'PUBLIC'
        AND b.diem_danh_gia IS NOT NULL;

    -- Kiểm tra RPC chi tiết quán.
    detail := public.get_public_restaurant(sample_id);

    IF detail IS NULL
        OR (detail#>>'{rating,average}')::numeric
            IS DISTINCT FROM expected_average
        OR (detail#>>'{rating,count}')::bigint
            IS DISTINCT FROM expected_count
    THEN
        RAISE EXCEPTION
            'FAIL NULL rating detail: got %, expected avg %, count %',
            detail->'rating',
            expected_average,
            expected_count;
    END IF;

    RAISE NOTICE
        'PASS: detail excludes PUBLIC reviews with NULL rating';

    -- Kiểm tra RPC danh sách quán.
    result := public.search_public_restaurants(
        p_page => 1,
        p_limit => 50
    );

    SELECT item.value
    INTO list_item
    FROM jsonb_array_elements(result->'data') AS item(value)
    WHERE (item.value->>'id')::bigint = sample_id;

    IF list_item IS NULL THEN
        RAISE EXCEPTION
            'FAIL NULL rating list: restaurant not found';
    END IF;

    IF (list_item#>>'{rating,average}')::numeric
            IS DISTINCT FROM expected_average
        OR (list_item#>>'{rating,count}')::bigint
            IS DISTINCT FROM expected_count
    THEN
        RAISE EXCEPTION
            'FAIL NULL rating list: got %, expected avg %, count %',
            list_item->'rating',
            expected_average,
            expected_count;
    END IF;

    RAISE NOTICE
        'PASS: list excludes PUBLIC reviews with NULL rating';
END;
$test$;