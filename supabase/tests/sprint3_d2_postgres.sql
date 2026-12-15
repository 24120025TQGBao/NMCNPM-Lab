-- PostgreSQL-only acceptance check. Run on a fresh disposable database after
-- tests/fixture.sql, apply.sql, and migrations/202612100003_resolve_reports.sql. Never run remotely.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users(id) VALUES
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333'),
  ('44444444-4444-4444-8444-444444444444');
INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi,vai_tro) VALUES
  ('11111111-1111-4111-8111-111111111111','Member','USER'),
  ('22222222-2222-4222-8222-222222222222','Admin','ADMIN'),
  ('33333333-3333-4333-8333-333333333333','Older reporter','USER'),
  ('44444444-4444-4444-8444-444444444444','Later reporter','USER');
INSERT INTO public.mon_an(ma_mon,ten_mon) VALUES (17,'Local test dish');
INSERT INTO public.cong_thuc(ma_ct,ma_mon,ma_nguoi_tao,ten_ct) VALUES
  (1,17,'11111111-1111-4111-8111-111111111111','Local recipe');
INSERT INTO public.bai_dang(ma_bai,ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai) VALUES
  (51,'11111111-1111-4111-8111-111111111111','RECIPE',1,'Local post','Body','PUBLIC');
INSERT INTO public.binh_luan(ma_bl,ma_bai,ma_tac_gia,noi_dung) VALUES
  (61,51,'11111111-1111-4111-8111-111111111111','Local comment');
INSERT INTO public.bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bai,ly_do,trang_thai,
  ma_nguoi_xu_ly,thoi_diem_xu_ly,ly_do_xu_ly) VALUES
  (101,'11111111-1111-4111-8111-111111111111',51,'First','PENDING',NULL,NULL,NULL),
  (102,'22222222-2222-4222-8222-222222222222',51,'Second','PENDING',NULL,NULL,NULL),
  (103,'33333333-3333-4333-8333-333333333333',51,'Old decision','DISMISSED',
   '22222222-2222-4222-8222-222222222222',now(),'Previously dismissed');

DO $$ BEGIN
  IF has_function_privilege('anon','public.resolve_report(bigint,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has resolve_report EXECUTE';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $$ BEGIN
  BEGIN
    PERFORM public.resolve_report(101,'RESOLVED','No permission');
    RAISE EXCEPTION 'member unexpectedly resolved a report';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SELECT public.resolve_report(101,'RESOLVED','Violation');
DO $$ BEGIN
  IF (SELECT count(*) FROM public.bao_cao
      WHERE ma_bai=51 AND trang_thai='RESOLVED'
        AND ma_nguoi_xu_ly=auth.uid() AND ly_do_xu_ly='Violation') <> 2 THEN
    RAISE EXCEPTION 'D2 did not resolve both pending reports';
  END IF;
  IF (SELECT trang_thai FROM public.bao_cao WHERE ma_bao_cao=103) <> 'DISMISSED' THEN
    RAISE EXCEPTION 'D2 changed an older decision';
  END IF;
  IF (SELECT trang_thai FROM public.bai_dang WHERE ma_bai=51) <> 'HIDDEN' THEN
    RAISE EXCEPTION 'D2 did not hide the target';
  END IF;
  BEGIN
    PERFORM public.resolve_report(102,'DISMISSED','Overwrite');
    RAISE EXCEPTION 'processed report unexpectedly changed';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
INSERT INTO public.bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bai,ly_do) VALUES
  (104,'44444444-4444-4444-8444-444444444444',51,'Hidden target');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SELECT public.resolve_report(104,'RESOLVED','Still a violation');
DO $$ BEGIN
  IF (SELECT trang_thai FROM public.bao_cao WHERE ma_bao_cao=104) <> 'RESOLVED' THEN
    RAISE EXCEPTION 'D2 rejected a hidden target';
  END IF;
  IF (SELECT count(*) FROM public.nhat_ky_kiem_duyet
      WHERE loai_doi_tuong='bao_cao' AND ma_doi_tuong IN ('101','102','104')) <> 3 THEN
    RAISE EXCEPTION 'D2 audit entries missing';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
INSERT INTO public.bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bl,ly_do) VALUES
  (201,'11111111-1111-4111-8111-111111111111',61,'Comment report A');
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
INSERT INTO public.bao_cao(ma_bao_cao,ma_nguoi_bao_cao,ma_bl,ly_do) VALUES
  (202,'33333333-3333-4333-8333-333333333333',61,'Comment report B');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SELECT public.resolve_report(201,'DISMISSED','No violation');
DO $$ BEGIN
  IF (SELECT trang_thai FROM public.bao_cao WHERE ma_bao_cao=201) <> 'DISMISSED'
      OR (SELECT trang_thai FROM public.bao_cao WHERE ma_bao_cao=202) <> 'PENDING'
      OR (SELECT trang_thai FROM public.binh_luan WHERE ma_bl=61) <> 'PUBLIC' THEN
    RAISE EXCEPTION 'dismissed decision changed another report or target';
  END IF;
END $$;

ROLLBACK;
