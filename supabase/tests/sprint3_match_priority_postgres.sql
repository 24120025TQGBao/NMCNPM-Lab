-- Run after the official baseline and Sprint 3 migrations, on a disposable local DB.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
VALUES ('00000000-0000-4000-8000-000000009101','00000000-0000-0000-0000-000000000000',
 'authenticated','authenticated','s3-match@example.invalid','x',now(),now(),now());
INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi)
VALUES ('00000000-0000-4000-8000-000000009101','S3 QA');
INSERT INTO public.nguyen_lieu(ma_nl,ten_nl) OVERRIDING SYSTEM VALUE VALUES
 (9101,'S3 match alpha'),(9102,'S3 match beta'),(9103,'S3 match gamma');
INSERT INTO public.mon_an(ma_mon,ten_mon) OVERRIDING SYSTEM VALUE VALUES
 (9101,'S3 priority tie'),(9102,'S3 priority best'),
 (9103,'S3 incomplete higher score');
INSERT INTO public.cong_thuc(ma_ct,ma_mon,ma_nguoi_tao,ten_ct,thoi_gian_phut,trang_thai_thanh_phan)
OVERRIDING SYSTEM VALUE VALUES
 (9101,9101,NULL,'Dataset tie',10,'COMPLETE'),
 (9102,9101,'00000000-0000-4000-8000-000000009101','User tie',10,'COMPLETE'),
 (9103,9102,NULL,'Dataset lower',10,'COMPLETE'),
 (9104,9102,'00000000-0000-4000-8000-000000009101','User higher',10,'COMPLETE'),
 (9105,9103,NULL,'Dataset lower complete',10,'COMPLETE'),
 (9106,9103,'00000000-0000-4000-8000-000000009101','User higher incomplete',10,'INCOMPLETE');
INSERT INTO public.ct_nguyen_lieu(ma_ct,ma_nl,so_luong,don_vi,vai_tro_nl) VALUES
 (9101,9101,1,'g','PRIMARY'),(9101,9102,1,'g','SECONDARY'),
 (9102,9101,1,'g','PRIMARY'),(9102,9102,1,'g','SECONDARY'),
 (9103,9101,1,'g','PRIMARY'),(9103,9102,1,'g','SECONDARY'),
 (9104,9101,1,'g','PRIMARY'),
 (9105,9101,1,'g','PRIMARY'),(9105,9102,1,'g','SECONDARY'),
 (9106,9101,1,'g','PRIMARY');
INSERT INTO public.buoc_cong_thuc(ma_ct,stt,noi_dung) VALUES
 (9101,1,'Nấu'),(9102,1,'Nấu'),(9103,1,'Nấu'),(9104,1,'Nấu'),
 (9105,1,'Nấu'),(9106,1,'Nấu');
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
DECLARE chosen bigint;
BEGIN
  SELECT ma_ct INTO chosen FROM public.match_dishes_v2(ARRAY[9101]::bigint[]) WHERE ma_mon=9101;
  IF chosen IS DISTINCT FROM 9101 THEN RAISE EXCEPTION 'dataset tie failed: %',chosen; END IF;
  SELECT ma_ct INTO chosen FROM public.match_dishes_v2(ARRAY[9101]::bigint[]) WHERE ma_mon=9102;
  IF chosen IS DISTINCT FROM 9104 THEN RAISE EXCEPTION 'best match failed: %',chosen; END IF;
  SELECT ma_ct INTO chosen FROM public.match_dishes_v2(ARRAY[9101]::bigint[]) WHERE ma_mon=9103;
  IF chosen IS DISTINCT FROM 9106 THEN RAISE EXCEPTION 'incomplete must not outrank match percent: %',chosen; END IF;
END $$;
ROLLBACK;
