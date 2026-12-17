BEGIN;

CREATE TABLE public.artist_profile (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    display_name text NOT NULL CHECK (
        display_name ~ '[^[:space:]]' AND char_length(display_name) <= 80
    ),
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.artist_profile (display_name) VALUES ('Jane Doe');

CREATE FUNCTION public.touch_artist_profile() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER artist_profile_updated BEFORE UPDATE ON public.artist_profile
FOR EACH ROW EXECUTE FUNCTION public.touch_artist_profile();

ALTER TABLE public.artist_profile ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.artist_profile FROM PUBLIC, anonymous, authenticated;
GRANT SELECT ON public.artist_profile TO anonymous, authenticated;
GRANT UPDATE (display_name) ON public.artist_profile TO authenticated;

CREATE POLICY profile_read ON public.artist_profile
FOR SELECT TO anonymous, authenticated USING (true);

CREATE POLICY profile_edit ON public.artist_profile
FOR UPDATE TO authenticated
USING (public.is_artist()) WITH CHECK (public.is_artist());

COMMIT;
