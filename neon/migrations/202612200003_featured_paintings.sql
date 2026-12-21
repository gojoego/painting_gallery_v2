BEGIN;
ALTER TABLE public.paintings ADD COLUMN featured boolean NOT NULL DEFAULT false;
COMMIT;
