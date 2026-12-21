BEGIN;
ALTER TABLE public.paintings
  ADD COLUMN secondary_paths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN photo_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN multi_photo boolean NOT NULL DEFAULT false;

-- Keys are single-use, including after removal. The registry never grants
-- access to an object. Only the current painting row describes attachments.
CREATE TABLE public.painting_object_keys (
  object_key text PRIMARY KEY,
  photo_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid()
);
ALTER TABLE public.painting_object_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.painting_object_keys FROM PUBLIC, anonymous, authenticated;
INSERT INTO public.painting_object_keys(object_key)
  SELECT photo_path FROM public.paintings WHERE photo_path IS NOT NULL;
UPDATE public.paintings p SET photo_ids = ARRAY[k.photo_id]
  FROM public.painting_object_keys k WHERE k.object_key = p.photo_path;

-- Runs before track_painting_revision (alphabetical order). Updated clients
-- supply a fresh revision nonce; the revision trigger generates the actual value.
CREATE FUNCTION public.attach_painting_photos() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous text[] := '{}';
  paths text[];
  path text;
  ident uuid;
BEGIN
  NEW.multi_photo := cardinality(NEW.secondary_paths) > 0;
  IF TG_OP = 'UPDATE' THEN
    previous := array_remove(ARRAY[OLD.photo_path] || OLD.secondary_paths, NULL);
    NEW.multi_photo := OLD.multi_photo OR NEW.multi_photo;
    IF OLD.multi_photo AND NEW.photo_path IS DISTINCT FROM OLD.photo_path
       AND NEW.revision IS NOT DISTINCT FROM OLD.revision THEN
      RAISE EXCEPTION 'Use the current editor for multiple photos' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF cardinality(NEW.secondary_paths) > 5 OR
     (cardinality(NEW.secondary_paths) > 0 AND
       (NEW.photo_path IS NULL OR array_ndims(NEW.secondary_paths) <> 1 OR array_lower(NEW.secondary_paths,1) <> 1)) THEN
    RAISE EXCEPTION 'Invalid photo count or order' USING ERRCODE = '23514';
  END IF;
  paths := NEW.secondary_paths;
  IF NEW.photo_path IS NOT NULL THEN paths := array_prepend(NEW.photo_path, paths); END IF;
  NEW.photo_ids := '{}';
  FOREACH path IN ARRAY paths LOOP
    IF path IS NULL OR path !~ ('^' || NEW.id::text || '/[0-9a-f-]+[.]webp$') THEN
      RAISE EXCEPTION 'Invalid photo owner' USING ERRCODE = '23514';
    END IF;
    IF path = ANY(previous) THEN
      SELECT photo_id INTO STRICT ident FROM public.painting_object_keys WHERE object_key = path;
    ELSE
      INSERT INTO public.painting_object_keys(object_key) VALUES (path) RETURNING photo_id INTO ident;
    END IF;
    IF ident = ANY(NEW.photo_ids) THEN
      RAISE EXCEPTION 'Duplicate photo' USING ERRCODE = '23514';
    END IF;
    NEW.photo_ids := array_append(NEW.photo_ids, ident);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.attach_painting_photos() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER attach_painting_photos BEFORE INSERT OR UPDATE OF photo_path, secondary_paths, photo_ids, multi_photo
ON public.paintings FOR EACH ROW EXECUTE FUNCTION public.attach_painting_photos();
COMMIT;
