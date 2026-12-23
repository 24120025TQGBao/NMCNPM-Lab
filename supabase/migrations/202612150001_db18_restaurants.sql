BEGIN;

ALTER TABLE public.quan_an
  ADD COLUMN IF NOT EXISTS gio_mo_cua text,
  ADD COLUMN IF NOT EXISTS mo_ta text,
  ADD COLUMN IF NOT EXISTS la_du_lieu_mau boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ma_mau_db18 text,
  ADD COLUMN IF NOT EXISTS nguon text,
  ADD COLUMN IF NOT EXISTS url_nguon text,
  ADD COLUMN IF NOT EXISTS giay_phep text,
  ADD COLUMN IF NOT EXISTS ngay_thu_thap timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS quan_an_ma_mau_db18_unique
  ON public.quan_an (ma_mau_db18);

COMMENT ON COLUMN public.quan_an.ma_mau_db18 IS
  'Stable key for the DB18 demo seed so reruns preserve restaurant IDs and owner edits.';
COMMENT ON COLUMN public.quan_an.ngay_thu_thap IS
  'Time when the source record was acquired, or when a demo record was created.';

CREATE OR REPLACE FUNCTION app_private.guard_restaurant_demo_metadata()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.la_du_lieu_mau OR NEW.ma_mau_db18 IS NOT NULL THEN
      RAISE EXCEPTION 'Only the seed process can mark restaurants as demo'
        USING ERRCODE = '42501';
    END IF;
  ELSIF (NEW.la_du_lieu_mau, NEW.ma_mau_db18)
        IS DISTINCT FROM (OLD.la_du_lieu_mau, OLD.ma_mau_db18) THEN
    RAISE EXCEPTION 'Only the seed process can change restaurant demo metadata'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_restaurant_demo_metadata ON public.quan_an;
CREATE TRIGGER guard_restaurant_demo_metadata
  BEFORE INSERT OR UPDATE ON public.quan_an
  FOR EACH ROW EXECUTE FUNCTION app_private.guard_restaurant_demo_metadata();

NOTIFY pgrst, 'reload schema';

COMMIT;
