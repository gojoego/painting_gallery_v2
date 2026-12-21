-- Run against the Neon development branch.
-- All test data is rolled back.

SELECT auth.uid();

BEGIN;

-- Use the configured artist rather than hardcoding a user ID.
DO $$
DECLARE
    artist_id UUID;
BEGIN
    PERFORM set_config('gallery_test.second_artist',
        (SELECT user_id::text FROM public.artist_access ORDER BY user_id DESC LIMIT 1), true);
    SELECT user_id INTO artist_id
    FROM public.artist_access ORDER BY user_id LIMIT 1;

    IF artist_id IS NULL THEN
        RAISE EXCEPTION 'No artist account configured';
    END IF;

    PERFORM set_config(
        'gallery_test.artist_id',
        artist_id::text,
        true
    );
END $$;

-- Test fixtures.
INSERT INTO public.paintings (id, title, visibility)
VALUES
    (
        '10000000-0000-4000-8000-000000000001',
        'Private draft test',
        'draft'
    ),
    (
        '10000000-0000-4000-8000-000000000003',
        'Hidden painting test',
        'hidden'
    );

INSERT INTO public.paintings (
    id,
    title,
    visibility,
    availability,
    width,
    height,
    photo_path
)
VALUES (
    '10000000-0000-4000-8000-000000000002',
    'Published painting test',
    'published',
    'sold',
    20,
    20,
    '10000000-0000-4000-8000-000000000002/abcd.webp'
);

-- ==========================================
-- Anonymous visitor
-- ==========================================

SET LOCAL ROLE anonymous;

SELECT set_config(
    'request.jwt.claims',
    '{"role":"anonymous"}',
    true
);

DO $$
BEGIN
    IF public.is_artist() THEN
        RAISE EXCEPTION 'Anonymous artist access';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.paintings
        WHERE id IN (
            '10000000-0000-4000-8000-000000000001',
            '10000000-0000-4000-8000-000000000003'
        )
    ) THEN
        RAISE EXCEPTION 'Private painting leaked';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.paintings
        WHERE id = '10000000-0000-4000-8000-000000000002'
    ) THEN
        RAISE EXCEPTION 'Published sold painting unavailable';
    END IF;

    BEGIN
        INSERT INTO public.paintings (title)
        VALUES ('Unauthorized');

        RAISE EXCEPTION 'Anonymous insert allowed';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    IF (SELECT count(biography) FROM public.artist_profile) <> 1 OR
       has_table_privilege(current_user, 'public.artist_profile', 'INSERT') OR
       has_table_privilege(current_user, 'public.artist_profile', 'DELETE') THEN
        RAISE EXCEPTION 'Invalid profile access for %', current_user;
    END IF;
    BEGIN
        UPDATE public.artist_profile SET display_name = 'Blocked';
        RAISE EXCEPTION 'Anonymous update permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        UPDATE public.artist_profile SET biography = 'Blocked';
        RAISE EXCEPTION 'Anonymous biography update permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    IF has_function_privilege(current_user,
        'public.update_artist_profile(text,text,timestamptz)', 'EXECUTE') THEN
        RAISE EXCEPTION 'Anonymous RPC execution granted';
    END IF;
    BEGIN
        PERFORM public.update_artist_profile('Blocked', 'Blocked',
            (SELECT updated_at FROM public.artist_profile));
        RAISE EXCEPTION 'Unauthorized profile mutation permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RAISE NOTICE 'PASS: Anonymous access';
END $$;

RESET ROLE;

-- ==========================================
-- Authenticated non-artist
-- ==========================================

SET LOCAL ROLE authenticated;

SELECT set_config(
    'request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}',
    true
);

DO $$
BEGIN
    IF public.is_artist() THEN
        RAISE EXCEPTION 'Non-artist authorized';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.paintings
        WHERE id IN (
            '10000000-0000-4000-8000-000000000001',
            '10000000-0000-4000-8000-000000000003'
        )
    ) THEN
        RAISE EXCEPTION 'Private painting leaked';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.paintings
        WHERE id = '10000000-0000-4000-8000-000000000002'
    ) THEN
        RAISE EXCEPTION 'Published painting unavailable';
    END IF;

    BEGIN
        INSERT INTO public.paintings (title)
        VALUES ('Unauthorized');

        RAISE EXCEPTION 'Non-artist insert allowed';
    EXCEPTION
        WHEN insufficient_privilege THEN NULL;
    END;

    UPDATE public.paintings
    SET title = 'Unauthorized'
    WHERE id = '10000000-0000-4000-8000-000000000002';

    IF FOUND THEN
        RAISE EXCEPTION 'Non-artist update allowed';
    END IF;

    DELETE FROM public.paintings
    WHERE id = '10000000-0000-4000-8000-000000000002';

    IF FOUND THEN
        RAISE EXCEPTION 'Non-artist delete allowed';
    END IF;

    IF (SELECT count(biography) FROM public.artist_profile) <> 1 OR
       has_table_privilege(current_user, 'public.artist_profile', 'INSERT') OR
       has_table_privilege(current_user, 'public.artist_profile', 'DELETE') THEN
        RAISE EXCEPTION 'Invalid profile access for %', current_user;
    END IF;
    BEGIN
        PERFORM public.update_artist_profile('Blocked', 'Blocked',
            (SELECT updated_at FROM public.artist_profile));
        RAISE EXCEPTION 'Unauthorized profile mutation permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RAISE NOTICE 'PASS: Non-artist access';
END $$;

RESET ROLE;

-- ==========================================
-- Authorized artist
-- ==========================================

SET LOCAL ROLE authenticated;

SELECT set_config(
    'request.jwt.claims',
    jsonb_build_object(
        'sub', current_setting('gallery_test.artist_id'),
        'role', 'authenticated'
    )::text,
    true
) IS NOT NULL AS claims_set;

DO $$
DECLARE
    test_id UUID;
BEGIN
    IF public.is_artist() IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Artist not authorized';
    END IF;

    IF (
        SELECT count(*)
        FROM public.paintings
        WHERE id IN (
            '10000000-0000-4000-8000-000000000001',
            '10000000-0000-4000-8000-000000000002',
            '10000000-0000-4000-8000-000000000003'
        )
    ) <> 3 THEN
        RAISE EXCEPTION 'Artist cannot read all paintings';
    END IF;

    INSERT INTO public.paintings (title)
    VALUES ('Artist insert test')
    RETURNING id INTO test_id;

    UPDATE public.paintings
    SET title = 'Artist update test'
    WHERE id = test_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Artist cannot update painting';
    END IF;

    DELETE FROM public.paintings
    WHERE id = test_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Artist cannot delete painting';
    END IF;

    IF (SELECT count(biography) FROM public.artist_profile) <> 1 OR
       has_table_privilege(current_user, 'public.artist_profile', 'INSERT') OR
       has_table_privilege(current_user, 'public.artist_profile', 'DELETE') THEN
        RAISE EXCEPTION 'Invalid profile access for %', current_user;
    END IF;
    IF has_any_column_privilege(current_user, 'public.artist_profile', 'UPDATE') THEN
        RAISE EXCEPTION 'Artist has direct UPDATE privileges';
    END IF;
    BEGIN
        UPDATE public.artist_profile SET display_name = 'Blocked', biography = 'Blocked';
        RAISE EXCEPTION 'Direct artist update permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM public.update_artist_profile('Blocked', '', NULL);
        RAISE EXCEPTION 'Missing version accepted';
    EXCEPTION WHEN null_value_not_allowed THEN NULL;
    END;

    RAISE NOTICE 'PASS: Artist CRUD access';

    BEGIN
        UPDATE public.paintings
        SET visibility = 'published'
        WHERE id = '10000000-0000-4000-8000-000000000001';

        RAISE EXCEPTION 'Incomplete publication allowed';
    EXCEPTION
        WHEN check_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.paintings
        SET width = -1
        WHERE id = '10000000-0000-4000-8000-000000000001';

        RAISE EXCEPTION 'Negative width allowed';
    EXCEPTION
        WHEN check_violation THEN NULL;
    END;

    RAISE NOTICE 'PASS: Painting constraints';
END $$;

-- Simulate an accidental broad grant inside this rollback-only transaction.
RESET ROLE;
GRANT UPDATE ON public.artist_profile TO authenticated;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    UPDATE public.artist_profile SET display_name = 'Blocked', biography = 'Blocked';
    IF FOUND THEN RAISE EXCEPTION 'Table grant bypassed version checks'; END IF;
END $$;
RESET ROLE;
REVOKE UPDATE ON public.artist_profile FROM authenticated;
SET LOCAL ROLE authenticated;

-- Both sessions opened the same version. Use a second account when configured.
DO $$
DECLARE
    original timestamptz;
    advanced timestamptz;
BEGIN
    SELECT updated_at INTO STRICT original FROM public.artist_profile;
    SELECT updated_at INTO STRICT advanced FROM public.update_artist_profile(
        'Studio Test', repeat('🎨', 5000), original);
    BEGIN
        PERFORM public.update_artist_profile('Studio Test', repeat('x', 5001), advanced);
        RAISE EXCEPTION 'Overlong biography accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    SELECT updated_at INTO STRICT original FROM public.update_artist_profile(
        'Studio Test', '', advanced) WHERE biography = '';
    SELECT updated_at INTO STRICT advanced FROM public.update_artist_profile(
        'Studio Test', E'First paragraph.\n\nSecond paragraph.', original)
        WHERE display_name = 'Studio Test' AND biography = E'First paragraph.\n\nSecond paragraph.';
    IF advanced <= original THEN RAISE EXCEPTION 'Version did not advance'; END IF;

    IF current_setting('gallery_test.second_artist') = current_setting('gallery_test.artist_id') THEN
        RAISE NOTICE 'Only one artist configured; testing two sessions of one account';
    END IF;
    PERFORM set_config('request.jwt.claims', jsonb_build_object(
        'sub', current_setting('gallery_test.second_artist'), 'role', 'authenticated'
    )::text, true);
    IF public.is_artist() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Second session denied'; END IF;
    PERFORM public.update_artist_profile('Stale edit', 'Stale biography', original);
    IF FOUND THEN RAISE EXCEPTION 'Stale edit overwrote first edit'; END IF;
    PERFORM public.update_artist_profile('Reviewed edit',
        E'First paragraph.\n\nSecond paragraph.', advanced);
    IF NOT FOUND THEN RAISE EXCEPTION 'Reviewed edit failed'; END IF;
    RAISE NOTICE 'PASS: Profile version checks';
END $$;

RESET ROLE;

SET LOCAL ROLE anonymous;
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM public.artist_profile WHERE display_name = 'Reviewed edit'
        AND biography = E'First paragraph.\n\nSecond paragraph.') THEN
        RAISE EXCEPTION 'Public profile did not preserve both edits';
    END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
    BEGIN
        INSERT INTO public.artist_profile (singleton, display_name) VALUES (false, 'Second');
        RAISE EXCEPTION 'Second profile permitted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;

RESET ROLE;
INSERT INTO public.collections(id, name) VALUES
 ('20000000-0000-4000-8000-000000000001','Fixture visible series'),
 ('20000000-0000-4000-8000-000000000002','Fixture hidden series'),
 ('20000000-0000-4000-8000-000000000003','Fixture empty series');
UPDATE public.paintings SET collection_id = '20000000-0000-4000-8000-000000000001',
  secondary_paths = ARRAY[id::text || '/b.webp'], featured = true
  WHERE id = '10000000-0000-4000-8000-000000000002';
UPDATE public.paintings SET collection_id = '20000000-0000-4000-8000-000000000002',
  photo_path = id::text || '/a.webp', secondary_paths = ARRAY[id::text || '/b.webp'], featured = true
  WHERE id IN ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');

SET LOCAL ROLE anonymous;
SELECT set_config('request.jwt.claims','{"role":"anonymous"}',true) IS NOT NULL;
DO $$
BEGIN
  IF (SELECT count(id) FROM public.collections WHERE name LIKE 'Fixture % series') <> 1
     OR NOT EXISTS (SELECT FROM public.collections WHERE name = 'Fixture visible series')
     OR EXISTS (SELECT FROM public.paintings WHERE id IN ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003'))
     OR NOT EXISTS (SELECT FROM public.paintings WHERE id='10000000-0000-4000-8000-000000000002'
        AND featured AND availability='sold' AND cardinality(photo_ids)=2)
     OR has_table_privilege(current_user,'public.painting_lifecycle','SELECT')
     OR has_function_privilege(current_user,'public.reorder_gallery(uuid[],uuid[])','EXECUTE')
     OR has_function_privilege(current_user,'public.pending_cleanup(uuid,uuid)','EXECUTE')
     OR has_function_privilege(current_user,'public.finish_cleanup(uuid,uuid,uuid)','EXECUTE')
  THEN RAISE EXCEPTION 'Anonymous artwork boundary'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001"}',true) IS NOT NULL;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.collections WHERE name='Fixture hidden series')
     OR EXISTS (SELECT FROM public.painting_lifecycle)
     OR has_table_privilege(current_user,'public.painting_object_keys','SELECT')
  THEN RAISE EXCEPTION 'Private data leaked'; END IF;
  DELETE FROM public.collections WHERE name='Fixture visible series';
  IF FOUND THEN RAISE EXCEPTION 'Non-artist collection delete'; END IF;
  BEGIN
    PERFORM public.pending_cleanup(NULL,NULL);
    RAISE EXCEPTION 'Non-artist cleanup read';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.finish_cleanup(NULL,NULL,NULL);
    RAISE EXCEPTION 'Non-artist cleanup write';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.reorder_gallery('{}','{}');
    RAISE EXCEPTION 'Non-artist reorder';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.collections(name) VALUES ('Blocked');
    RAISE EXCEPTION 'Non-artist creation';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SELECT set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('gallery_test.artist_id'),'role','authenticated')::text,true) IS NOT NULL;
DO $$
DECLARE
  work uuid := '10000000-0000-4000-8000-000000000002';
  other_work uuid := '10000000-0000-4000-8000-000000000003';
  item public.paintings%ROWTYPE;
  before_ids uuid[];
  versions uuid[];
  desired uuid[];
  cid uuid;
  prior uuid;
BEGIN
  INSERT INTO public.collections(name) VALUES ('Fixture new') RETURNING id INTO cid;
  UPDATE public.collections SET name='Fixture renamed', description='Synthetic' WHERE id=cid;
  BEGIN
    INSERT INTO public.collections(name) VALUES ('  ');
    RAISE EXCEPTION 'Blank name';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT * INTO item FROM public.paintings WHERE id=work;
  before_ids := item.photo_ids;
  prior := item.revision;
  UPDATE public.paintings SET collection_id=cid, photo_path=secondary_paths[1],
    secondary_paths=ARRAY[photo_path], revision=gen_random_uuid()
    WHERE id=work AND revision=prior RETURNING * INTO item;
  IF item.photo_ids <> ARRAY[before_ids[2],before_ids[1]] OR item.revision=prior THEN
    RAISE EXCEPTION 'Promotion lost identity'; END IF;
  DELETE FROM public.paintings WHERE id=work AND revision=prior;
  IF FOUND THEN RAISE EXCEPTION 'Stale deletion'; END IF;
  BEGIN
    UPDATE public.paintings SET photo_path=id::text || '/cc.webp' WHERE id=work;
    RAISE EXCEPTION 'Unsafe legacy replacement';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.paintings SET secondary_paths=ARRAY[other_work::text || '/b.webp'] WHERE id=work;
    RAISE EXCEPTION 'Wrong owner';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.paintings SET secondary_paths=ARRAY[photo_path] WHERE id=work;
    RAISE EXCEPTION 'Duplicate path';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.paintings SET photo_path=NULL,secondary_paths='{}',revision=gen_random_uuid() WHERE id=work;
    RAISE EXCEPTION 'Published without photo';
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE public.paintings SET secondary_paths=ARRAY(SELECT work::text || '/' || i || '.webp' FROM generate_series(1,5) i)
    WHERE id=work RETURNING * INTO item;
  IF cardinality(item.photo_ids) <> 6 THEN RAISE EXCEPTION 'Missing photos'; END IF;
  BEGIN
    UPDATE public.paintings SET secondary_paths=array_append(secondary_paths,work::text || '/6.webp') WHERE id=work;
    RAISE EXCEPTION 'Seventh photo';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.paintings SET secondary_paths=ARRAY[work::text || '/abcd.webp'] WHERE id=work;
    RAISE EXCEPTION 'Reused retired key';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  DELETE FROM public.collections WHERE id=cid;
  IF NOT EXISTS (SELECT FROM public.paintings WHERE id=work AND collection_id IS NULL) THEN
    RAISE EXCEPTION 'Collection cascade'; END IF;
  UPDATE public.paintings SET visibility='published',width=5,height=7 WHERE id=other_work;
  SELECT array_agg(revision ORDER BY gallery_rank DESC), array_agg(id ORDER BY gallery_rank)
    INTO versions, desired FROM public.paintings WHERE visibility='published';
  IF desired[cardinality(desired)] <> other_work THEN RAISE EXCEPTION 'Publication placement'; END IF;
  IF public.reorder_gallery(versions,desired[2:]) OR public.reorder_gallery(versions,array_fill(work, ARRAY[cardinality(desired)]))
    OR public.reorder_gallery(NULL,desired) THEN RAISE EXCEPTION 'Invalid order accepted'; END IF;
  IF NOT public.reorder_gallery(versions,desired) THEN RAISE EXCEPTION 'Valid order rejected'; END IF;
  IF public.reorder_gallery(versions,desired) THEN RAISE EXCEPTION 'Stale order accepted'; END IF;
  IF desired <> (SELECT array_agg(id ORDER BY gallery_rank DESC) FROM public.paintings WHERE visibility='published')
  THEN RAISE EXCEPTION 'Order stale guard or persistence'; END IF;
  BEGIN
    UPDATE public.paintings SET gallery_rank = 0 WHERE id=work;
    RAISE EXCEPTION 'Direct rank write';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.paintings SET visibility='hidden' WHERE id=other_work;
  IF EXISTS (SELECT FROM public.paintings WHERE id=other_work AND gallery_rank IS NOT NULL) THEN
    RAISE EXCEPTION 'Hidden work retained rank'; END IF;
  FOR item IN SELECT * FROM public.paintings WHERE id IN (work,other_work,'10000000-0000-4000-8000-000000000001') LOOP
    DELETE FROM public.paintings WHERE id=item.id AND revision=item.revision;
    IF NOT EXISTS (SELECT FROM public.painting_lifecycle WHERE painting_id=item.id AND deleted_revision=item.revision)
    THEN RAISE EXCEPTION 'Missing receipt'; END IF;
    IF (SELECT count(*) FROM public.pending_cleanup(item.id,item.revision)) <> cardinality(item.photo_ids)
       OR EXISTS (SELECT FROM public.pending_cleanup(item.id,gen_random_uuid()))
       OR public.finish_cleanup(item.id,gen_random_uuid(),item.photo_ids[1])
       OR public.finish_cleanup(item.id,item.revision,gen_random_uuid())
    THEN RAISE EXCEPTION 'Wrong cleanup manifest'; END IF;
    IF NOT public.finish_cleanup(item.id,item.revision,item.photo_ids[1]) THEN RAISE EXCEPTION 'Cleanup failed'; END IF;
    IF NOT public.finish_cleanup(item.id,item.revision,item.photo_ids[1]) THEN RAISE EXCEPTION 'Repeated cleanup failed'; END IF;
    IF NOT EXISTS (SELECT FROM public.painting_lifecycle WHERE painting_id=item.id
      AND deleted_photos=item.photo_ids AND pending_photos=item.photo_ids[2:])
    THEN RAISE EXCEPTION 'Incorrect remaining photos'; END IF;
    BEGIN
      INSERT INTO public.paintings(id) VALUES (item.id);
      RAISE EXCEPTION 'Reclaimed painting identity';
    EXCEPTION WHEN unique_violation THEN NULL; END;
  END LOOP;
  RAISE NOTICE 'PASS: Photo ownership, collections, publication order and deletion';
END $$;
RESET ROLE;
ROLLBACK;
