BEGIN;

REVOKE UPDATE ON public.artist_profile FROM PUBLIC, anonymous, authenticated;
REVOKE UPDATE (display_name, biography) ON public.artist_profile
    FROM PUBLIC, anonymous, authenticated;

-- Deny direct updates even if a parent role grants UPDATE later.
DROP POLICY profile_edit ON public.artist_profile;

-- Run as the table owner. Caller identity comes from the request JWT.
CREATE FUNCTION public.update_artist_profile(
    p_display_name text,
    p_biography text,
    p_expected_version timestamptz
) RETURNS TABLE (display_name text, biography text, updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF public.is_artist() IS NOT TRUE THEN
        RAISE EXCEPTION 'Artist access required' USING ERRCODE = '42501';
    END IF;
    IF p_expected_version IS NULL THEN
        RAISE EXCEPTION 'Profile version required' USING ERRCODE = '22004';
    END IF;

    RETURN QUERY
    UPDATE public.artist_profile AS profile
       SET display_name = p_display_name, biography = p_biography
     WHERE profile.singleton AND profile.updated_at = p_expected_version
    RETURNING profile.display_name, profile.biography, profile.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.update_artist_profile(text, text, timestamptz)
    FROM PUBLIC, anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.update_artist_profile(text, text, timestamptz)
    TO authenticated;

COMMIT;
