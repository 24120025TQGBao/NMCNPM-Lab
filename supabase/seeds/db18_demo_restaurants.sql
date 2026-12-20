-- Run as the database owner with -v db18_owner_id=<active demo profile UUID>.
-- Locations are illustrative map pins. Names, addresses, hours and prices are demo data.
\set ON_ERROR_STOP on

BEGIN;

SELECT set_config('db18.owner_id', (:'db18_owner_id')::uuid::text, true);

-- Prevent concurrent runs from interleaving seed validation and writes.
SELECT pg_advisory_xact_lock(hashtext('public.quan_an.db18_demo_seed'));

CREATE TEMP TABLE db18_restaurant_seed (
  seed_key text PRIMARY KEY,
  name text NOT NULL,
  area text NOT NULL,
  latitude numeric(10,7) NOT NULL,
  longitude numeric(10,7) NOT NULL,
  hours text NOT NULL,
  note text NOT NULL
) ON COMMIT DROP;

INSERT INTO db18_restaurant_seed VALUES
  ('DB18-01', 'Phở Mây Sớm', 'Khu vực Hồ Con Rùa, TP.HCM', 10.7820500, 106.6984500, '06:00–13:00', 'Phở bò và phở bò viên.'),
  ('DB18-02', 'Bếp Nắng Nhỏ', 'Khu vực Hồ Con Rùa, TP.HCM', 10.7825800, 106.6988500, '10:00–20:00', 'Cá kho và gỏi cuốn.'),
  ('DB18-03', 'Bún Riêu Lá Me', 'Khu vực Công viên Tao Đàn, TP.HCM', 10.7758600, 106.6910800, '07:00–14:00', 'Bún riêu cua.'),
  ('DB18-04', 'Góc Cuốn Mùa Hè', 'Khu vực Công viên Tao Đàn, TP.HCM', 10.7771000, 106.6924500, '11:00–21:00', 'Gỏi cuốn thập cẩm.'),
  ('DB18-05', 'Cháo Bếp Êm', 'Khu vực Chợ Bến Thành, TP.HCM', 10.7724700, 106.6981600, '06:00–11:00', 'Cháo gà.'),
  ('DB18-06', 'Phở Ngõ Ban Mai', 'Khu vực Chợ Bến Thành, TP.HCM', 10.7734200, 106.6991200, '06:30–14:00', 'Phở bò.'),
  ('DB18-07', 'Bún Trộn Vòm Lá', 'Khu vực Công viên Lê Văn Tám, TP.HCM', 10.7882500, 106.6934500, '09:30–19:00', 'Bún bò trộn và gỏi cuốn.'),
  ('DB18-08', 'Quán Nồi Đất', 'Khu vực Công viên Lê Văn Tám, TP.HCM', 10.7889600, 106.6941500, '10:30–20:30', 'Cơm ăn kèm cá kho tộ.'),
  ('DB18-09', 'Bún Bò Gió Kênh', 'Khu vực cầu Kiệu, TP.HCM', 10.7927500, 106.6889800, '06:30–15:00', 'Bún bò miền Nam.'),
  ('DB18-10', 'Bếp Chay Hạt Mưa', 'Khu vực cầu Kiệu, TP.HCM', 10.7935800, 106.6901600, '08:00–18:00', 'Bún riêu chay.'),
  ('DB18-11', 'Phở Sân Gạch', 'Khu vực Công viên Gia Định, TP.HCM', 10.8124300, 106.6745200, '06:00–14:00', 'Phở bò và phở bò viên.'),
  ('DB18-12', 'Cháo Mộc Ven Vườn', 'Khu vực Công viên Gia Định, TP.HCM', 10.8132400, 106.6754900, '07:00–19:00', 'Cháo gà miền Bắc.');

CREATE TEMP TABLE db18_menu_seed (
  seed_key text NOT NULL REFERENCES db18_restaurant_seed,
  dish_name text NOT NULL,
  price numeric(12,2) NOT NULL,
  PRIMARY KEY (seed_key, dish_name)
) ON COMMIT DROP;

INSERT INTO db18_menu_seed VALUES
  ('DB18-01', 'Phở bò', 52000), ('DB18-01', 'Phở bò viên', 54000),
  ('DB18-02', 'Cá kho tộ miền Tây', 65000), ('DB18-02', 'Gỏi cuốn thập cẩm', 32000),
  ('DB18-03', 'Bún riêu cua', 44000), ('DB18-03', 'Bún riêu cua đồng', 49000),
  ('DB18-04', 'Gỏi cuốn thập cẩm', 36000),
  ('DB18-05', 'Cháo gà miền Bắc', 42000),
  ('DB18-06', 'Phở bò', 59000),
  ('DB18-07', 'bún bò trộn', 52000), ('DB18-07', 'Gỏi cuốn thập cẩm', 33000),
  ('DB18-08', 'Cá kho tộ miền Tây', 70000),
  ('DB18-09', 'Bún bò miền Nam', 56000),
  ('DB18-10', 'Bún riêu cua chay', 41000),
  ('DB18-11', 'Phở bò', 55000), ('DB18-11', 'Phở bò viên', 57000),
  ('DB18-12', 'Cháo gà miền Bắc', 46000);

CREATE TEMP TABLE db18_menu_catalog ON COMMIT DROP AS
SELECT selection.dish_name, min(d.ma_mon) AS dish_id, count(d.ma_mon) AS match_count
FROM (SELECT DISTINCT dish_name FROM db18_menu_seed) AS selection
LEFT JOIN public.mon_an AS d
  ON lower(btrim(d.ten_mon)) = lower(selection.dish_name) AND d.trang_thai = 'ACTIVE'
GROUP BY selection.dish_name;

DO $$
DECLARE
  owner_id uuid := current_setting('db18.owner_id')::uuid;
  unresolved_dishes text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.nguoi_dung WHERE ma_nd = owner_id AND trang_thai = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'DB18 requires an active demo owner in public.nguoi_dung';
  END IF;

  SELECT string_agg(dish_name || ' (' || match_count || ' matches)', ', ' ORDER BY dish_name)
  INTO unresolved_dishes
  FROM db18_menu_catalog
  WHERE match_count <> 1;

  IF unresolved_dishes IS NOT NULL THEN
    RAISE EXCEPTION 'DB18 requires a single active catalog match for each menu dish: %',
      unresolved_dishes;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.quan_an AS q
    JOIN db18_restaurant_seed AS seed ON seed.seed_key = q.ma_mau_db18
    WHERE q.ma_chu_so_huu <> owner_id OR NOT q.la_du_lieu_mau
  ) THEN
    RAISE EXCEPTION 'DB18 seed keys already belong to a different owner or non-demo record';
  END IF;
END;
$$;

WITH new_restaurants AS (
  INSERT INTO public.quan_an (
    ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, trang_thai, gio_mo_cua, mo_ta,
    la_du_lieu_mau, ma_mau_db18, nguon, url_nguon, giay_phep, ngay_thu_thap
  )
  SELECT current_setting('db18.owner_id')::uuid,
    seed.name, seed.area || ' (vị trí minh họa)', seed.latitude, seed.longitude, 'ACTIVE',
    seed.hours, 'Dữ liệu mẫu demo. ' || seed.note, true, seed.seed_key,
    'Nhóm dự án tự lập — DB18', 'https://nmcnpm1661.atlassian.net/browse/KAN-279',
    NULL, TIMESTAMPTZ '2026-12-15 00:00:00+07'
  FROM db18_restaurant_seed AS seed
  ON CONFLICT (ma_mau_db18) DO NOTHING
  RETURNING ma_quan, ma_mau_db18
)
INSERT INTO public.thuc_don (ma_quan, ma_mon, gia_ban)
SELECT q.ma_quan, catalog.dish_id, menu.price
FROM new_restaurants AS q
JOIN db18_menu_seed AS menu ON menu.seed_key = q.ma_mau_db18
JOIN db18_menu_catalog AS catalog ON catalog.dish_name = menu.dish_name;

SELECT count(DISTINCT q.ma_quan) AS demo_restaurants, count(menu.ma_mon) AS menu_items
FROM db18_restaurant_seed AS seed
JOIN public.quan_an AS q ON q.ma_mau_db18 = seed.seed_key
LEFT JOIN public.thuc_don AS menu ON menu.ma_quan = q.ma_quan;

COMMIT;
