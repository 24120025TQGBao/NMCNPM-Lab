-- Draft only. Promote with Supabase CLI after verifying remote migration history.
-- Apply after 202611110003_moderation.sql and DB17's report security changes.
-- No live database write authorized.
BEGIN;
CREATE OR REPLACE FUNCTION public.resolve_report(report_id bigint, decision text, reason text)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  r public.bao_cao;
  target_status text;
BEGIN
  IF NOT app_private.is_admin() THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE = '42501';
  END IF;
  IF decision IS NULL OR decision NOT IN ('RESOLVED','DISMISSED')
     OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Valid decision and reason required' USING ERRCODE = '22023';
  END IF;

  -- Read the target key first, then lock that target before checking the report
  -- again. Two admins acting on different reports of one target serialize here.
  SELECT * INTO r FROM public.bao_cao WHERE ma_bao_cao = report_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report not found' USING ERRCODE = 'P0002'; END IF;

  IF decision = 'RESOLVED' THEN
    IF r.ma_bai IS NOT NULL THEN
      SELECT trang_thai INTO target_status FROM public.bai_dang
        WHERE ma_bai = r.ma_bai FOR UPDATE;
    ELSE
      SELECT trang_thai INTO target_status FROM public.binh_luan
        WHERE ma_bl = r.ma_bl FOR UPDATE;
    END IF;
    IF target_status IS NULL OR target_status = 'DELETED' THEN
      RAISE EXCEPTION 'Target not found' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  SELECT * INTO r FROM public.bao_cao WHERE ma_bao_cao = report_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report not found' USING ERRCODE = 'P0002'; END IF;
  IF r.trang_thai <> 'PENDING' THEN
    RAISE EXCEPTION 'ERR_REPORT_ALREADY_PROCESSED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.moderation_reason', reason, true);
  IF decision = 'RESOLVED' THEN
    IF target_status <> 'HIDDEN' THEN
      IF r.ma_bai IS NOT NULL THEN
        UPDATE public.bai_dang SET trang_thai = 'HIDDEN' WHERE ma_bai = r.ma_bai;
      ELSE
        UPDATE public.binh_luan SET trang_thai = 'HIDDEN' WHERE ma_bl = r.ma_bl;
      END IF;
    END IF;
    UPDATE public.bao_cao
      SET trang_thai = 'RESOLVED', ma_nguoi_xu_ly = auth.uid(),
          thoi_diem_xu_ly = clock_timestamp(), ly_do_xu_ly = reason
      WHERE trang_thai = 'PENDING'
        AND ((r.ma_bai IS NOT NULL AND ma_bai = r.ma_bai)
          OR (r.ma_bl IS NOT NULL AND ma_bl = r.ma_bl));
  ELSE
    UPDATE public.bao_cao
      SET trang_thai = 'DISMISSED', ma_nguoi_xu_ly = auth.uid(),
          thoi_diem_xu_ly = clock_timestamp(), ly_do_xu_ly = reason
      WHERE ma_bao_cao = report_id;
  END IF;
  PERFORM set_config('app.moderation_reason', '', true);
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_report(bigint,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_report(bigint,text,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
