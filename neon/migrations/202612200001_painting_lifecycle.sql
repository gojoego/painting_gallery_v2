BEGIN;

ALTER TABLE public.paintings ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid();

-- A durable deletion receipt can be read after a lost HTTP response. Retain
-- identities so a later insert cannot reclaim a deleted painting's namespace.
CREATE TABLE public.painting_lifecycle (
  painting_id uuid PRIMARY KEY,
  deleted_revision uuid
);
ALTER TABLE public.painting_lifecycle ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.painting_lifecycle FROM PUBLIC, anonymous, authenticated;
GRANT SELECT ON public.painting_lifecycle TO authenticated;
CREATE POLICY artist_receipts ON public.painting_lifecycle FOR SELECT TO authenticated
  USING ((SELECT public.is_artist()));
INSERT INTO public.painting_lifecycle(painting_id) SELECT id FROM public.paintings;

CREATE FUNCTION public.track_painting_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.painting_lifecycle SET deleted_revision = OLD.revision WHERE painting_id = OLD.id;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.painting_lifecycle(painting_id) VALUES (NEW.id);
  ELSIF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Painting identity cannot change' USING ERRCODE = '23514';
  END IF;
  NEW.revision := gen_random_uuid();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.track_painting_revision() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER track_painting_revision BEFORE INSERT OR UPDATE OR DELETE ON public.paintings
FOR EACH ROW EXECUTE FUNCTION public.track_painting_revision();
COMMIT;
