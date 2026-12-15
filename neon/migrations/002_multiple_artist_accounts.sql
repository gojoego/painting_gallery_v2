BEGIN;

ALTER TABLE public.artist_access
DROP COLUMN singleton;

ALTER TABLE public.artist_access
DROP CONSTRAINT artist_access_user_id_key;

ALTER TABLE public.artist_access
ADD CONSTRAINT artist_access_pkey
PRIMARY KEY (user_id);

COMMIT;