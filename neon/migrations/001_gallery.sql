BEGIN;

CREATE TABLE public.paintings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT CHECK (char_length(title) <= 200),
    medium TEXT CHECK (char_length(medium) <= 200),
    description TEXT CHECK (char_length(description) <= 5000),
    width NUMERIC(8,3) CHECK (width > 0 AND width <= 10000),
    height NUMERIC(8,3) CHECK (height > 0 AND height <= 10000),
    depth NUMERIC(8,3) CHECK (depth > 0 AND depth <= 10000),
    price_cents BIGINT CHECK (
        price_cents >= 0 AND price_cents <= 999999999
    ),
    availability TEXT NOT NULL DEFAULT 'available'
        CHECK (availability IN ('available', 'sold')),
    visibility TEXT NOT NULL DEFAULT 'draft'
        CHECK (visibility IN ('draft', 'published', 'hidden')),
    photo_path TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT valid_photo_path CHECK (
        photo_path IS NULL OR
        photo_path ~ ('^' || id::text || '/[0-9a-f-]+[.]webp$')
    ),

    CONSTRAINT publish_complete CHECK (
        visibility <> 'published' OR (
            photo_path IS NOT NULL
            AND width IS NOT NULL
            AND height IS NOT NULL
        )
    )
);

ALTER TABLE public.paintings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.paintings
FROM PUBLIC, anonymous, authenticated;

CREATE TABLE public.artist_access (
    singleton BOOLEAN PRIMARY KEY DEFAULT TRUE
        CHECK (singleton),
    user_id UUID NOT NULL UNIQUE
        REFERENCES neon_auth."user"(id)
        ON DELETE CASCADE
);

ALTER TABLE public.artist_access
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.artist_access
FROM PUBLIC, anonymous, authenticated;

CREATE FUNCTION public.is_artist()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.artist_access
        WHERE user_id = (SELECT auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.is_artist()
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_artist()
TO anonymous, authenticated;

GRANT USAGE ON SCHEMA public
TO anonymous, authenticated;

GRANT SELECT ON public.paintings
TO anonymous, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.paintings
TO authenticated;

CREATE POLICY published_read
ON public.paintings
FOR SELECT
TO anonymous, authenticated
USING (visibility = 'published');

CREATE POLICY artist_read
ON public.paintings
FOR SELECT
TO authenticated
USING ((SELECT public.is_artist()));

CREATE POLICY artist_insert
ON public.paintings
FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.is_artist()));

CREATE POLICY artist_update
ON public.paintings
FOR UPDATE
TO authenticated
USING ((SELECT public.is_artist()))
WITH CHECK ((SELECT public.is_artist()));

CREATE POLICY artist_delete
ON public.paintings
FOR DELETE
TO authenticated
USING ((SELECT public.is_artist()));

COMMIT;