BEGIN;

-- A clock adjustment or two writes in one tick must never reuse a version.
CREATE OR REPLACE FUNCTION public.touch_artist_profile() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
    RETURN NEW;
END;
$$;

COMMIT;
