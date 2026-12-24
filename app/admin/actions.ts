
'use server';

import { log } from '@/lib/observability/logger';
import { report } from '@/lib/observability/report';
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { processPhoto } from '@/lib/paintings/painting-image-processing';
import { z } from 'zod';
import { editorFields, editorPainting } from './editor-painting';
import { getAuth } from '@/lib/auth/server';
import { requireArtist } from '@/lib/db';
import {
  uploadPaintingPhoto,
  deletePaintingPhoto,
} from '@/lib/storage';
import { maxPhotos, pathsOf, planPhotos, type PhotoRow } from '@/lib/paintings/photos';
import { paintingSchema, canPublish, type EditablePainting } from '@/lib/paintings/painting';

export type ActionState = {
  error?: string;
  success?: string;
};

type PaintingResult = ActionState & { saved?: EditablePainting };

type Database = Awaited<ReturnType<typeof requireArtist>>;

type PaintingValues = z.infer<typeof paintingSchema>;

export async function signIn(
  _: ActionState,
  form: FormData
): Promise<ActionState> {
  const emailValue = form.get('email');
  const password = form.get('password');

  if (typeof emailValue !== 'string' || typeof password !== 'string') {
    return { error: 'Enter a valid email and password.' };
  }

  const email = emailValue.trim();

  if (
    !z.email().safeParse(email).success ||
    !password ||
    password.length > 128
  ) {
    return { error: 'Enter a valid email and password.' };
  }

  const { error } = await getAuth().signIn.email({
    email,
    password,
  });

  if (error) {
    if (error.status >= 500) report('auth.provider_failed');
    return {
      error: 'Unable to sign in. Check your email and password.',
    };
  }

  redirect('/admin');
}

export async function signOut() {
  const { data, error } = await getAuth().signOut();
  if (error || !data?.success) throw new Error('Sign-out could not be confirmed.');
  redirect('/admin/login');
}

export async function createDraft() {
  const db = await requireArtist();

  const { data, error } = await db
    .from('paintings')
    .insert({})
    .select('id')
    .single();

  if (error) {
    throw new Error('Unable to create a draft. Please try again.');
  }

  log('info', 'painting.created');
  redirect(`/admin/paintings/${data.id}`);
}

async function removePhoto(path: string | null): Promise<void> {
  if (!path) return;

  try {
    await deletePaintingPhoto(path);
  } catch (error) {
    unstable_rethrow(error);
    report('storage.cleanup_failed', error);
  }
}
async function reconcilePhoto(
  db: Database,
  id: string,
  uploaded: string | null,
  removed: string[],
): Promise<void> {
  if (!uploaded) return;

  try {
    const { data, error } = await db
      .from('paintings')
      .select('photo_path,secondary_paths,photo_ids')
      .eq('id', id)
      .single();

    if (error || !data) {
      log('warn', 'storage.reconciliation_failed');
    } else {
      const attached = pathsOf(data);
      if (attached.includes(uploaded)) {
        await Promise.all(removed.filter(path => !attached.includes(path)).map(removePhoto));
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    report('storage.reconciliation_failed', error);
  }
}


function submittedPhotos(snapshot: PhotoRow, form: FormData, uploaded: string | null) {
  const retained = form.getAll('photoId');
  const discarded = form.getAll('removedId');
  if (retained.length + discarded.length !== snapshot.photo_ids.length ||
      snapshot.photo_ids.some(id => !retained.includes(id) && !discarded.includes(id))) {
    return 'Photo list changed. Reload before saving.';
  }
  const order = z.array(z.uuid()).max(maxPhotos).safeParse(retained);
  const target = form.get('target') ?? 'add';
  const plan = order.success && typeof target === 'string'
    ? planPhotos(snapshot, order.data, target, uploaded) : null;
  if (!plan) return 'Invalid photo selection. Check the order and six-photo limit.';
  return plan;
}

async function persistPainting(
  db: Database,
  id: string,
  painting: PaintingValues,
  snapshot: PhotoRow & { revision: string },
  form: FormData,
): Promise<string | EditablePainting> {
  const photo = await processPhoto(form);
  if (!photo.ok) {
    log('debug', 'image.rejected');
    return photo.error;
  }

  const uploaded = photo.bytes
    ? `${id}/${crypto.randomUUID()}.webp`
    : null;

  const plan = submittedPhotos(snapshot, form, uploaded);
  if (typeof plan === 'string') return plan;
  const { next, removed } = plan;
  const photoPath = next[0] ?? null;
  const collection = form.get('collection_id') || null;
  if (collection !== null && !z.uuid().safeParse(collection).success) return 'Choose a valid collection.';
  if (form.has('featured') && form.get('featured') !== 'on') return 'Invalid featured setting.';
  const { price, ...values } = painting;

  if (
    values.visibility === 'published' &&
    !canPublish({ ...values, photo_path: photoPath })
  ) {
    return 'Publishing requires a photo and positive width and height.';
  }

  if (uploaded && photo.bytes) {
    try {
      await uploadPaintingPhoto(uploaded, photo.bytes);
    } catch (error) {
      unstable_rethrow(error);
      report('image.upload_failed', error);
      return 'Photo upload failed. Please try again.';
    }
  }

  const started = performance.now();
  let saved: EditablePainting;
  try {
    const { data, error } = await db
      .from('paintings')
      .update({
        ...values,
        price_cents: price,
        featured: form.has('featured'),
        collection_id: collection,
        photo_path: photoPath,
        secondary_paths: next.slice(1),
        revision: crypto.randomUUID(),
      })
      .eq('id', id)
      .eq('revision', snapshot.revision)
      .select(editorFields)
      .single();

    if (error || data?.id !== id || !data.revision || !Array.isArray(data.photo_ids)) {
      if (error && /^(22|23|42)[0-9A-Z]{3}$/.test(error.code) && error.code !== '23505') {
        // PostgreSQL confirmed a data, constraint,
        // or access violation.
        await removePhoto(uploaded);
      } else {
        if (error?.code === 'PGRST116') log('warn', 'painting.revision_conflict');
        else if (error?.code !== '23505') report('painting.save_uncertain');
        await reconcilePhoto(db, id, uploaded, removed);
      }

      return 'Unable to save the painting. Please try again.';
    }
    saved = editorPainting(data);
  } catch (error) {
    unstable_rethrow(error);
    report('painting.save_uncertain', error);
    await reconcilePhoto(db, id, uploaded, removed);
    return 'Unable to confirm the painting was saved.';
  }

  log('info', 'painting.updated', {
    visibility: values.visibility, durationMs: performance.now() - started,
  });
  if (uploaded && removed.length) log('info', 'image.replaced');
  await Promise.all(removed.map(removePhoto));

  return saved;
}

function getSuccessMessage(
  visibility: PaintingValues['visibility']
): string {
  switch (visibility) {
    case 'published':
      return 'Painting published. It is now visible in the gallery.';
    case 'hidden':
      return 'Painting hidden. It is no longer publicly accessible.';
    default:
      return 'Draft saved privately.';
  }
}

export async function savePainting(
  id: string,
  _: ActionState,
  form: FormData
): Promise<PaintingResult> {
  try {
    return await saveArtistPainting(id, form);
  } catch (error) {
    unstable_rethrow(error);
    report('application.request_failed', error);
    return { error: 'Could not confirm the save. Check the painting before trying again.' };
  }
}

async function saveArtistPainting(id: string, form: FormData): Promise<PaintingResult> {
  const db = await requireArtist();

  if (!z.uuid().safeParse(id).success) {
    return { error: 'Invalid painting.' };
  }

  const parsed = paintingSchema.safeParse(Object.fromEntries(form));

  if (!parsed.success) {
    return {
      error: parsed.error.issues
        .map(i => `${i.path.join('.')}: ${i.message}`)
        .join(' '),
    };
  }

  const revision = form.get('revision');
  if (!z.uuid().safeParse(revision).success) return { error: 'Reload this painting before saving.' };
  let snapshot: PhotoRow & { revision: string };
  try {
    const { data, error } = await db
      .from('paintings')
      .select('photo_path,secondary_paths,photo_ids,revision')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116' && error.code !== '42501') report('database.request_failed');
    if (error || !data) return { error: 'Unable to load the painting. Please try again.' };
    if (data.revision !== revision) {
      log('warn', 'painting.revision_conflict');
      return { error: 'Painting changed. Reload before saving.' };
    }
    snapshot = data;
  } catch (error) {
    unstable_rethrow(error);
    report('database.request_failed', error);
    return { error: 'Unable to load the painting. Please try again.' };
  }

  const result = await persistPainting(
    db,
    id,
    parsed.data,
    snapshot,
    form
  );

  if (typeof result === 'string') {
    return { error: result };
  }

  revalidatePath('/', 'layout');

  return {
    saved: result,
    success: getSuccessMessage(parsed.data.visibility),
  };
}
