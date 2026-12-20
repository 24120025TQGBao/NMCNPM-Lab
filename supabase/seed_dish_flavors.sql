BEGIN;

INSERT INTO public.thuoc_tinh_mon (nhom_tt, gia_tri)
VALUES
    ('KHAU_VI', 'Mặn'),
    ('KHAU_VI', 'Cay'),
    ('KHAU_VI', 'Ngọt'),
    ('KHAU_VI', 'Chua'),
    ('KHAU_VI', 'Thanh')
ON CONFLICT (nhom_tt, gia_tri) DO NOTHING;

WITH flavor_mapping AS (
    SELECT *
    FROM (
        VALUES
            (17, ARRAY['Mặn']),
            (18, ARRAY['Thanh']),
            (19, ARRAY['Mặn']),
            (20, ARRAY['Mặn']),
            (21, ARRAY['Mặn']),
            (22, ARRAY['Mặn']),
            (23, ARRAY['Mặn']),
            (24, ARRAY['Mặn', 'Cay']),
            (25, ARRAY['Mặn', 'Cay']),
            (26, ARRAY['Mặn']),
            (27, ARRAY['Mặn']),
            (28, ARRAY['Mặn']),
            (29, ARRAY['Mặn']),
            (30, ARRAY['Mặn']),
            (31, ARRAY['Chua', 'Thanh']),
            (32, ARRAY['Chua', 'Thanh']),
            (33, ARRAY['Thanh']),
            (34, ARRAY['Thanh']),
            (35, ARRAY['Thanh']),
            (36, ARRAY['Ngọt', 'Thanh']),
            (37, ARRAY['Thanh']),
            (38, ARRAY['Chua', 'Thanh']),
            (39, ARRAY['Thanh']),
            (40, ARRAY['Thanh']),
            (41, ARRAY['Thanh']),
            (42, ARRAY['Thanh']),
            (43, ARRAY['Chua']),
            (44, ARRAY['Chua', 'Thanh']),
            (45, ARRAY['Chua', 'Thanh']),
            (46, ARRAY['Mặn', 'Chua', 'Ngọt']),
            (47, ARRAY['Thanh']),
            (48, ARRAY['Thanh']),
            (49, ARRAY['Thanh']),
            (50, ARRAY['Mặn', 'Ngọt']),
            (51, ARRAY['Mặn']),
            (52, ARRAY['Ngọt']),
            (53, ARRAY['Chua', 'Ngọt']),
            (54, ARRAY['Thanh']),
            (55, ARRAY['Mặn']),
            (56, ARRAY['Mặn']),
            (57, ARRAY['Mặn']),
            (58, ARRAY['Mặn']),
            (59, ARRAY['Chua', 'Thanh']),
            (60, ARRAY['Thanh']),
            (61, ARRAY['Thanh']),
            (62, ARRAY['Ngọt', 'Thanh']),
            (63, ARRAY['Mặn']),
            (64, ARRAY['Mặn']),
            (65, ARRAY['Mặn', 'Cay']),
            (66, ARRAY['Mặn', 'Ngọt']),
            (67, ARRAY['Mặn', 'Ngọt']),
            (68, ARRAY['Mặn']),
            (69, ARRAY['Mặn']),
            (70, ARRAY['Mặn', 'Chua']),
            (71, ARRAY['Mặn']),
            (72, ARRAY['Mặn', 'Chua']),
            (73, ARRAY['Mặn']),
            (74, ARRAY['Mặn', 'Ngọt']),
            (75, ARRAY['Mặn']),
            (76, ARRAY['Mặn', 'Cay']),
            (77, ARRAY['Mặn']),
            (78, ARRAY['Mặn']),
            (79, ARRAY['Thanh']),
            (80, ARRAY['Mặn', 'Ngọt']),
            (81, ARRAY['Mặn']),
            (82, ARRAY['Mặn']),
            (83, ARRAY['Mặn', 'Cay']),
            (84, ARRAY['Mặn', 'Chua', 'Ngọt']),
            (85, ARRAY['Mặn', 'Ngọt']),
            (86, ARRAY['Mặn']),
            (87, ARRAY['Chua', 'Ngọt']),
            (88, ARRAY['Thanh'])
    ) AS v(ma_mon, flavors)
),


expanded AS (
    SELECT
        ma_mon,
        unnest(flavors) AS gia_tri
    FROM flavor_mapping
)

-- 4. Ánh xạ món ăn với thuộc tính khẩu vị
INSERT INTO public.mon_an_thuoc_tinh (ma_mon, ma_tt)
SELECT
    e.ma_mon,
    tt.ma_tt
FROM expanded e
JOIN public.mon_an m
    ON m.ma_mon = e.ma_mon
JOIN public.thuoc_tinh_mon tt
    ON tt.nhom_tt = 'KHAU_VI'
    AND tt.gia_tri = e.gia_tri
WHERE m.trang_thai = 'ACTIVE'
AND NOT EXISTS (
    SELECT 1
    FROM public.mon_an_thuoc_tinh mt
    WHERE mt.ma_mon = e.ma_mon
    AND mt.ma_tt = tt.ma_tt
);

COMMIT;