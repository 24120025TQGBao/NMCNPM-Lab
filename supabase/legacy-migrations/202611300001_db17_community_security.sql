-- DB17: after DB15d/DB15e and the existing access/moderation migrations.
BEGIN;

-- Hiding is independent of the resolution workflow; keep its decision intact.
ALTER TABLE public.bao_cao ADD COLUMN an_luc timestamptz;
COMMENT ON COLUMN public.bao_cao.an_luc IS
  'Soft deletion by an active admin. Hidden reports remain available to admins and retain their resolution and audit history.';

-- Add restrictive boundaries so legacy permissive policies cannot widen access.
DO $$ DECLARE r record; action text; expr text; visibility text; writable text; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('bao_cao','app_private.is_admin() OR (app_private.active_user() AND ma_nguoi_bao_cao=auth.uid() AND an_luc IS NULL)',
      'app_private.active_user() AND ma_nguoi_bao_cao=auth.uid() AND trang_thai=''PENDING'' AND an_luc IS NULL',
      'app_private.is_admin()','false'),
    ('nhat_ky_kiem_duyet','app_private.is_admin()','false','false','false'),
    ('cam_xuc','app_private.public_post(ma_bai) OR (app_private.active_user() AND ma_nd=auth.uid()) OR app_private.is_admin()',
      'app_private.active_user() AND ma_nd=auth.uid() AND app_private.public_post(ma_bai)',
      'app_private.active_user() AND ma_nd=auth.uid() AND app_private.public_post(ma_bai)',
      'app_private.active_user() AND ma_nd=auth.uid()'),
    ('binh_luan','(trang_thai=''PUBLIC'' AND app_private.public_post(ma_bai)) OR (app_private.active_user() AND ma_tac_gia=auth.uid()) OR app_private.is_admin()',
      'app_private.active_user() AND ma_tac_gia=auth.uid() AND trang_thai=''PUBLIC'' AND app_private.public_post(ma_bai)',
      'app_private.active_user() AND (ma_tac_gia=auth.uid() OR app_private.is_admin())','false')
  ) AS p(t,read_expr,insert_expr,update_expr,delete_expr) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',r.t);
    FOREACH action IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
      expr:=CASE action WHEN 'SELECT' THEN r.read_expr WHEN 'INSERT' THEN r.insert_expr
        WHEN 'UPDATE' THEN r.update_expr ELSE r.delete_expr END;
      visibility:=CASE WHEN action='INSERT' THEN '' ELSE ' USING ('||expr||')' END;
      writable:=CASE WHEN action IN ('INSERT','UPDATE') THEN ' WITH CHECK ('||expr||')' ELSE '' END;
      EXECUTE format('CREATE POLICY %I ON public.%I AS PERMISSIVE FOR %s TO anon,authenticated%s%s',
        'db17_allow_'||lower(action),r.t,action,visibility,writable);
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO anon,authenticated%s%s',
        'db17_limit_'||lower(action),r.t,action,visibility,writable);
    END LOOP;
  END LOOP;
END $$;
GRANT SELECT ON public.binh_luan,public.cam_xuc TO anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.bao_cao,public.binh_luan TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.cam_xuc TO authenticated;
GRANT SELECT ON public.nhat_ky_kiem_duyet TO authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.nhat_ky_kiem_duyet FROM PUBLIC,anon,authenticated,service_role;
REVOKE DELETE,TRUNCATE ON public.bao_cao FROM PUBLIC,anon,authenticated,service_role;

-- Replace only the report trigger; the shared guard still protects other tables.
CREATE FUNCTION app_private.guard_report_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); reason text:=nullif(btrim(current_setting('app.moderation_reason',true)),'');
BEGIN
  IF TG_OP IN ('DELETE','TRUNCATE') THEN
    RAISE EXCEPTION 'Reports must be retained; use hide_report' USING ERRCODE='23514';
  END IF;
  IF actor IS NULL AND coalesce(auth.role(),'') IN ('anon','authenticated') THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;
  IF actor IS NOT NULL AND NOT app_private.active_user() THEN
    RAISE EXCEPTION 'Account is locked or missing' USING ERRCODE='42501';
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.an_luc IS NOT NULL OR (actor IS NOT NULL AND
      (NEW.ma_nguoi_bao_cao<>actor OR NEW.trang_thai<>'PENDING')) THEN
      RAISE EXCEPTION 'Reports must start visible and pending under your identity' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.an_luc IS DISTINCT FROM OLD.an_luc THEN
    IF NOT app_private.is_admin() THEN
      RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
    END IF;
    IF OLD.an_luc IS NOT NULL OR NEW.an_luc IS NULL OR reason IS NULL OR reason !~ '[^[:space:]]'
      OR (to_jsonb(NEW)-'an_luc') IS DISTINCT FROM (to_jsonb(OLD)-'an_luc') THEN
      RAISE EXCEPTION 'Hide once with a reason; preserve the report and its decision' USING ERRCODE='23514';
    END IF;
    NEW.an_luc:=clock_timestamp();
    INSERT INTO public.nhat_ky_kiem_duyet(loai_doi_tuong,ma_doi_tuong,ma_nguoi_thuc_hien,
      vai_tro_luc_xu_ly,trang_thai_truoc,trang_thai_sau,ly_do)
    VALUES ('bao_cao',OLD.ma_bao_cao::text,actor,'ADMIN',OLD.trang_thai,'HIDDEN',reason);
  ELSIF actor IS NOT NULL THEN
    IF NOT app_private.is_admin() OR OLD.trang_thai<>'PENDING' OR NEW.trang_thai NOT IN ('RESOLVED','DISMISSED')
      OR NEW.ma_nguoi_xu_ly IS DISTINCT FROM actor
      OR (to_jsonb(NEW)-ARRAY['trang_thai','ma_nguoi_xu_ly','thoi_diem_xu_ly','ly_do_xu_ly'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['trang_thai','ma_nguoi_xu_ly','thoi_diem_xu_ly','ly_do_xu_ly']) THEN
      RAISE EXCEPTION 'Only an active admin can resolve a pending report' USING ERRCODE='42501';
    END IF;
    NEW.thoi_diem_xu_ly:=clock_timestamp();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER guard_write ON public.bao_cao;
CREATE TRIGGER guard_write BEFORE INSERT OR UPDATE OR DELETE ON public.bao_cao
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_report_write();
CREATE TRIGGER retain_reports_truncate BEFORE TRUNCATE ON public.bao_cao
  FOR EACH STATEMENT EXECUTE FUNCTION app_private.guard_report_write();
REVOKE ALL ON FUNCTION app_private.guard_report_write() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.hide_report(report_id bigint,reason text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE previous_reason text:=current_setting('app.moderation_reason',true);
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF reason IS NULL OR reason !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.moderation_reason',reason,true);
  UPDATE public.bao_cao SET an_luc=clock_timestamp() WHERE ma_bao_cao=report_id AND an_luc IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Visible report not found' USING ERRCODE='P0002'; END IF;
  PERFORM set_config('app.moderation_reason',coalesce(previous_reason,''),true);
END $$;

-- Backend calls with the verified admin JWT; retain the existing RPC signature.
CREATE OR REPLACE FUNCTION public.set_account_state(user_id uuid,new_state text,reason text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE previous_reason text:=current_setting('app.moderation_reason',true);
BEGIN
  IF NOT app_private.is_admin() THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
  IF new_state IS NULL OR new_state NOT IN ('ACTIVE','LOCKED') OR reason IS NULL OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Valid state and reason required' USING ERRCODE='22023'; END IF;
  IF user_id=auth.uid() AND new_state='LOCKED' THEN
    RAISE EXCEPTION 'Cannot lock your own account' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.moderation_reason',reason,true);
  UPDATE public.nguoi_dung SET trang_thai=new_state WHERE ma_nd=user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found' USING ERRCODE='P0002'; END IF;
  PERFORM set_config('app.moderation_reason',coalesce(previous_reason,''),true);
END $$;
REVOKE ALL ON FUNCTION public.hide_report(bigint,text),public.set_account_state(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hide_report(bigint,text),public.set_account_state(uuid,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
