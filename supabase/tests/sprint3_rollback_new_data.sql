-- Synthetic new data for rollback rehearsal on a restored local copy only.
-- Never run on the hosted database. The caller must use a local copy database.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  test_user uuid := '00000000-0000-4000-8000-000000099999';
  ingredient_id bigint;
  group_id bigint;
  dish_id bigint;
  recipe_id bigint;
  post_id bigint;
BEGIN
  IF current_database() !~ '^s3_rollback_data_copy_[0-9]{14}$' THEN
    RAISE EXCEPTION 'Rollback fixture may run only on a local rollback-data copy';
  END IF;
  SELECT min(ma_nl) INTO ingredient_id FROM public.nguyen_lieu;
  SELECT min(ma_nhom) INTO group_id FROM public.nhom_di_ung;
  IF ingredient_id IS NULL OR group_id IS NULL THEN
    RAISE EXCEPTION 'Hosted catalog fixture is missing';
  END IF;
  INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
  VALUES (test_user,'00000000-0000-0000-0000-000000000000',
    'authenticated','authenticated','s3-rollback@example.invalid','x',now(),now(),now());
  INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi)
  VALUES (test_user,'S3 rollback synthetic user')
  ON CONFLICT (ma_nd) DO UPDATE SET ten_hien_thi=excluded.ten_hien_thi;
  INSERT INTO public.han_che_an_uong(ma_nd,loai_han_che,ma_nhom)
  VALUES (test_user,'ALLERGY',group_id);
  INSERT INTO public.mon_an(ten_mon,trang_thai)
  VALUES ('S3 rollback synthetic dish','ACTIVE') RETURNING ma_mon INTO dish_id;
  INSERT INTO public.cong_thuc(ma_mon,ma_nguoi_tao,ten_ct,thoi_gian_phut,trang_thai_thanh_phan,trang_thai)
  VALUES (dish_id,test_user,'S3 rollback synthetic recipe',10,'COMPLETE','ACTIVE')
  RETURNING ma_ct INTO recipe_id;
  INSERT INTO public.ct_nguyen_lieu(ma_ct,ma_nl,vai_tro_nl,so_luong,don_vi)
  VALUES (recipe_id,ingredient_id,'PRIMARY',1,'g');
  INSERT INTO public.buoc_cong_thuc(ma_ct,stt,noi_dung)
  VALUES (recipe_id,1,'Cook');
  INSERT INTO public.bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai)
  VALUES (test_user,'RECIPE',recipe_id,'S3 rollback synthetic post','Local only','PUBLIC')
  RETURNING ma_bai INTO post_id;
  INSERT INTO public.cam_xuc(ma_nd,ma_bai,loai_cam_xuc)
  VALUES (test_user,post_id,'DISLIKE');
  INSERT INTO public.bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do)
  VALUES (test_user,post_id,'S3 rollback synthetic report');
END $$;
COMMIT;
