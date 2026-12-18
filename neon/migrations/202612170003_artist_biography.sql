BEGIN;

ALTER TABLE public.artist_profile
    ADD COLUMN biography text NOT NULL DEFAULT ''
    CHECK (char_length(biography) <= 5000);

UPDATE public.artist_profile
SET biography = 'Welcome to my collection of original paintings. This is a space to explore the work, take a closer look, and find a painting that speaks to you.';

GRANT UPDATE (biography) ON public.artist_profile TO authenticated;

COMMIT;
