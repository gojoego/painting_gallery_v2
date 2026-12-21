BEGIN;
ALTER TABLE public.paintings ADD COLUMN gallery_rank bigint;
CREATE SEQUENCE public.gallery_publication;
REVOKE ALL ON SEQUENCE public.gallery_publication FROM PUBLIC, anonymous, authenticated;

WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY created_at, id DESC) AS position
  FROM public.paintings WHERE visibility = 'published'
)
UPDATE public.paintings p SET gallery_rank = ranked.position FROM ranked WHERE p.id = ranked.id;
SELECT setval('public.gallery_publication', count(*) + 1, false)
FROM public.paintings WHERE visibility = 'published';

CREATE FUNCTION public.place_publication() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.visibility <> 'published' THEN NEW.gallery_rank := NULL;
  ELSIF TG_OP = 'INSERT' OR OLD.visibility <> 'published' THEN
    NEW.gallery_rank := nextval('public.gallery_publication');
  ELSE NEW.gallery_rank := OLD.gallery_rank;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.place_publication() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER place_publication BEFORE INSERT OR UPDATE OF visibility ON public.paintings
FOR EACH ROW EXECUTE FUNCTION public.place_publication();

-- Preserve existing artist edits but reserve rank writes for the checked RPC.
REVOKE UPDATE ON public.paintings FROM authenticated;
GRANT UPDATE (title, medium, description, width, height, depth, price_cents,
  availability, visibility, photo_path, revision, secondary_paths, featured, collection_id)
ON public.paintings TO authenticated;

CREATE FUNCTION public.reorder_gallery(expected uuid[], desired uuid[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ids uuid[];
  versions uuid[];
BEGIN
  IF NOT public.is_artist() THEN RAISE insufficient_privilege; END IF;
  -- Block publication, deletion and competing reorders until the complete
  -- snapshot has been checked and all new positions have committed.
  LOCK TABLE public.paintings IN SHARE ROW EXCLUSIVE MODE;
  SELECT array_agg(id ORDER BY gallery_rank DESC, created_at DESC, id),
         array_agg(revision ORDER BY gallery_rank DESC, created_at DESC, id)
    INTO ids, versions FROM public.paintings WHERE visibility = 'published';
  IF ids IS NULL OR expected IS DISTINCT FROM versions OR desired IS NULL
    OR array_ndims(desired) IS DISTINCT FROM 1 OR cardinality(ids) <> cardinality(desired)
    OR NOT (ids <@ desired AND desired <@ ids)
  THEN RETURN false; END IF;
  UPDATE public.paintings p SET gallery_rank = cardinality(ids) + 1 - d.position
    FROM unnest(desired) WITH ORDINALITY AS d(id, position)
    WHERE p.id = d.id AND p.visibility = 'published';
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.reorder_gallery(uuid[], uuid[]) FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_gallery(uuid[], uuid[]) TO authenticated;
COMMIT;
