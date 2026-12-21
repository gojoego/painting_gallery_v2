BEGIN;
CREATE TABLE public.collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (name = btrim(name) AND name ~ '[^[:space:]]' AND char_length(name) <= 100),
  description text CHECK (char_length(description) <= 2000),
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE UNIQUE INDEX collection_name ON public.collections(lower(name));
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collections FROM PUBLIC, anonymous, authenticated;
GRANT SELECT(id,name,description) ON public.collections TO anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collections TO authenticated;
ALTER TABLE public.paintings ADD COLUMN collection_id uuid REFERENCES public.collections(id) ON DELETE SET NULL;
CREATE INDEX paintings_collection ON public.paintings(collection_id);
CREATE POLICY artist_collections ON public.collections FOR ALL TO authenticated
  USING ((SELECT public.is_artist())) WITH CHECK ((SELECT public.is_artist()));
CREATE POLICY public_collections ON public.collections FOR SELECT TO anonymous, authenticated
  USING (EXISTS (SELECT FROM public.paintings p WHERE p.collection_id = collections.id AND p.visibility = 'published'));
COMMIT;
