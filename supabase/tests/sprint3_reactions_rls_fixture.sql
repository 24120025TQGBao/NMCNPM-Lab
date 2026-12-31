-- Local test fixture for the deployed DB17 member/guest cam_xuc boundary.
-- Apply only to a disposable database after the interaction migrations.
CREATE OR REPLACE FUNCTION app_private.public_post(id bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT 1 FROM public.bai_dang
    WHERE ma_bai=id AND trang_thai='PUBLIC')
$$;
GRANT USAGE ON SCHEMA app_private TO anon,authenticated;
REVOKE ALL ON FUNCTION app_private.public_post(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.public_post(bigint) TO anon,authenticated;

ALTER TABLE public.cam_xuc ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.cam_xuc TO anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.cam_xuc TO authenticated;

CREATE POLICY db17_allow_select ON public.cam_xuc AS PERMISSIVE FOR SELECT
  TO anon,authenticated USING (
    app_private.public_post(ma_bai)
    OR (app_private.active_user() AND ma_nd=auth.uid()));
CREATE POLICY db17_limit_select ON public.cam_xuc AS RESTRICTIVE FOR SELECT
  TO anon,authenticated USING (
    app_private.public_post(ma_bai)
    OR (app_private.active_user() AND ma_nd=auth.uid()));
CREATE POLICY db17_allow_insert ON public.cam_xuc AS PERMISSIVE FOR INSERT
  TO anon,authenticated WITH CHECK (
    app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai));
CREATE POLICY db17_limit_insert ON public.cam_xuc AS RESTRICTIVE FOR INSERT
  TO anon,authenticated WITH CHECK (
    app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai));
CREATE POLICY db17_allow_update ON public.cam_xuc AS PERMISSIVE FOR UPDATE
  TO anon,authenticated USING (
    app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai))
  WITH CHECK (app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai));
CREATE POLICY db17_limit_update ON public.cam_xuc AS RESTRICTIVE FOR UPDATE
  TO anon,authenticated USING (
    app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai))
  WITH CHECK (app_private.active_user() AND ma_nd=auth.uid()
    AND app_private.public_post(ma_bai));
CREATE POLICY db17_allow_delete ON public.cam_xuc AS PERMISSIVE FOR DELETE
  TO anon,authenticated USING (app_private.active_user() AND ma_nd=auth.uid());
CREATE POLICY db17_limit_delete ON public.cam_xuc AS RESTRICTIVE FOR DELETE
  TO anon,authenticated USING (app_private.active_user() AND ma_nd=auth.uid());
