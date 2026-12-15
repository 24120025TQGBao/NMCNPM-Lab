-- Run on a disposable local database after the official migration chain.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
VALUES ('00000000-0000-4000-8000-000000009102','00000000-0000-0000-0000-000000000000',
 'authenticated','authenticated','s3-profile@example.invalid','x',now(),now(),now());
INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi)
VALUES ('00000000-0000-4000-8000-000000009102','S3 profile');
INSERT INTO public.nhom_di_ung(ma_nhom,slug,ten_nhom) OVERRIDING SYSTEM VALUE
VALUES (9101,'s3-test-group','S3 test group');
INSERT INTO public.nguyen_lieu(ma_nl,ten_nl) OVERRIDING SYSTEM VALUE VALUES (9104,'S3 profile ingredient');
INSERT INTO public.han_che_an_uong(ma_nd,loai_han_che,ma_nl)
VALUES ('00000000-0000-4000-8000-000000009102','AVOID',9104);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009102',true);
DO $$
DECLARE got jsonb;
BEGIN
  SELECT public.get_own_allergies() INTO got;
  IF got->'ingredient_restrictions' <> '[{"ingredient_id":9104,"type":"AVOID"}]'::jsonb THEN
    RAISE EXCEPTION 'existing canonical restriction not visible: %',got;
  END IF;
END $$;
SELECT public.update_own_profile('Updated S3',NULL,'No peanuts');
SELECT public.replace_own_allergies(ARRAY[9101]::bigint[],
  '[{"ingredient_id":9104,"type":"ALLERGY"}]'::jsonb);
DO $$
DECLARE got jsonb;
BEGIN
  SELECT public.get_own_allergies() INTO got;
  IF got->'allergy_group_ids' <> '[9101]'::jsonb OR
    got->'ingredient_restrictions' <> '[{"ingredient_id":9104,"type":"ALLERGY"}]'::jsonb THEN
    RAISE EXCEPTION 'replacement failed: %',got;
  END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT ghi_chu_an_uong FROM public.ho_so_an_uong WHERE ma_nd='00000000-0000-4000-8000-000000009102') <> 'No peanuts'
     OR (SELECT count(*) FROM public.han_che_an_uong WHERE ma_nd='00000000-0000-4000-8000-000000009102') <> 2
  THEN RAISE EXCEPTION 'profile write failed'; END IF;
END $$;
ROLLBACK;
