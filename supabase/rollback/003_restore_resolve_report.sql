-- Compatibility rollback; retains all rows and audit history.
BEGIN;
CREATE OR REPLACE FUNCTION public.resolve_report(report_id bigint, decision text, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r public.bao_cao;
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF decision IS NULL OR decision NOT IN ('RESOLVED','DISMISSED') OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Valid decision and reason required' USING ERRCODE='22023'; END IF;
  SELECT * INTO r FROM public.bao_cao WHERE ma_bao_cao=report_id FOR UPDATE;
  IF NOT FOUND OR r.trang_thai<>'PENDING' THEN RAISE EXCEPTION 'Pending report not found' USING ERRCODE='P0002'; END IF;
  IF decision='RESOLVED' THEN
    PERFORM public.moderate_content(CASE WHEN r.ma_bai IS NOT NULL THEN 'POST' ELSE 'COMMENT' END,coalesce(r.ma_bai,r.ma_bl),reason);
  END IF;
  UPDATE public.bao_cao SET trang_thai=decision,ma_nguoi_xu_ly=auth.uid(),thoi_diem_xu_ly=clock_timestamp(),ly_do_xu_ly=reason
    WHERE ma_bao_cao=report_id;
END $function$;
NOTIFY pgrst,'reload schema';
COMMIT;
