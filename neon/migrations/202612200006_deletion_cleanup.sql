BEGIN;

-- A NULL manifest denotes an older receipt whose attachments are unknown.
ALTER TABLE public.painting_lifecycle
  ADD COLUMN deleted_photos uuid[],
  ADD COLUMN pending_photos uuid[] NOT NULL DEFAULT '{}';

CREATE FUNCTION public.record_deleted_photos() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.painting_lifecycle
     SET deleted_photos = OLD.photo_ids, pending_photos = OLD.photo_ids
   WHERE painting_id = OLD.id AND deleted_revision = OLD.revision;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing deletion receipt'; END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.record_deleted_photos() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER record_deleted_photos AFTER DELETE ON public.paintings
FOR EACH ROW EXECUTE FUNCTION public.record_deleted_photos();

-- Single-use keys and painting IDs make retirement permanent. Resolve only
-- keys on this exact receipt and fail closed if any attachment remains.
CREATE FUNCTION public.pending_cleanup(work uuid, version uuid)
RETURNS TABLE(photo_id uuid, object_key text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_artist() THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY
    SELECT k.photo_id, k.object_key
    FROM public.painting_lifecycle l
    JOIN public.painting_object_keys k ON k.photo_id = ANY(l.pending_photos)
    WHERE l.painting_id = work AND l.deleted_revision = version
      AND k.photo_id = ANY(l.deleted_photos)
      AND k.object_key ~ ('^' || work::text || '/[0-9a-f-]+[.]webp$')
      AND NOT EXISTS (SELECT FROM public.paintings p WHERE p.id = work
        OR p.photo_path = k.object_key OR k.object_key = ANY(p.secondary_paths)
        OR k.photo_id = ANY(p.photo_ids));
END;
$$;

CREATE FUNCTION public.finish_cleanup(work uuid, version uuid, photo uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_artist() THEN RAISE insufficient_privilege; END IF;
  -- Concurrent updates remove just their own ID from the latest row.
  UPDATE public.painting_lifecycle SET pending_photos = array_remove(pending_photos, photo)
    WHERE painting_id = work AND deleted_revision = version AND photo = ANY(deleted_photos);
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.pending_cleanup(uuid,uuid), public.finish_cleanup(uuid,uuid,uuid)
  FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.pending_cleanup(uuid,uuid), public.finish_cleanup(uuid,uuid,uuid)
  TO authenticated;
COMMIT;
