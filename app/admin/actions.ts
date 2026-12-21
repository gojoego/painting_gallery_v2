
'use server';

import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import sharp from 'sharp';
import { z } from 'zod';
import { getAuth } from '@/lib/auth/server';
import { requireArtist } from '@/lib/db';
import {
  uploadPaintingPhoto,
  deletePaintingPhoto,
} from '@/lib/storage';
import { pathsOf, planPhotos, type PhotoRow } from '@/lib/photos';
import { maxPhotoBytes, photoSizeError } from '@/lib/painting-upload';
import { paintingSchema, canPublish, type Painting } from '@/lib/painting';

export type ActionState = {
  error?: string;
  success?: string;
};

type PaintingResult = ActionState & { saved?: Painting };

type Database = Awaited<ReturnType<typeof requireArtist>>;

type PaintingValues = z.infer<typeof paintingSchema>;

type ProcessedPhoto =
  | { ok: true; bytes: Buffer | null }
  | { ok: false; error: string };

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

  redirect(`/admin/paintings/${data.id}`);
}

async function processPhoto(
  file: FormDataEntryValue | null
): Promise<ProcessedPhoto> {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: true, bytes: null };
  }

  if (file.size > maxPhotoBytes) {
    return { ok: false, error: photoSizeError };
  }

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return { ok: false, error: 'Use a JPEG, PNG, or WebP photo.' };
  }

  const input = Buffer.from(await file.arrayBuffer());

  const image = sharp(input, {
    limitInputPixels: 40000000,
    animated: false,
  });

  const meta = await image.metadata();

  if (
    !['jpeg', 'png', 'webp'].includes(meta.format || '') ||
    (meta.pages || 1) > 1
  ) {
    return {
      ok: false,
      error: 'Use a single JPEG, PNG, or WebP image.',
    };
  }

  const bytes = await image
    .rotate()
    .resize({
      width: 2400,
      height: 2400,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 88 })
    .toBuffer();

  if (bytes.length > maxPhotoBytes) {
    return {
      ok: false,
      error: 'This photo is too large after processing. Choose a smaller image.',
    };
  }

  return { ok: true, bytes };
}

async function removePhoto(path: string | null): Promise<void> {
  if (!path) return;

  try {
    await deletePaintingPhoto(path);
  } catch (error) {
    unstable_rethrow(error);
    console.warn('Unable to clean up painting photo.');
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

    if (!error && data) {
      const attached = pathsOf(data);
      if (attached.includes(uploaded)) {
        await Promise.all(removed.filter(path => !attached.includes(path)).map(removePhoto));
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    console.warn('Unable to reconcile painting photo.');
  }
}


async function persistPainting(
  db: Database,
  id: string,
  painting: PaintingValues,
  snapshot: PhotoRow & { revision: string },
  form: FormData,
): Promise<string | Painting> {
  let photo: ProcessedPhoto;

  try {
    if (form.getAll('photo').length > 1) return 'Choose one photo per save.';
    photo = await processPhoto(form.get('photo'));
  } catch (error) {
    unstable_rethrow(error);
    return 'Unable to process the photo. Choose a valid image and try again.';
  }

  if (!photo.ok) return photo.error;

  const uploaded = photo.bytes
    ? `${id}/${crypto.randomUUID()}.webp`
    : null;

  const order = z.array(z.uuid()).max(6).safeParse(form.getAll('photoId'));
  const retained = form.getAll('photoId');
  const discarded = form.getAll('removedId');
  if (retained.length + discarded.length !== snapshot.photo_ids.length ||
      snapshot.photo_ids.some(id => !retained.includes(id) && !discarded.includes(id))) {
    return 'Photo list changed. Reload before saving.';
  }
  const target = form.get('target') ?? 'add';
  const plan = order.success && typeof target === 'string'
    ? planPhotos(snapshot, order.data, target, uploaded) : null;
  if (!plan) return 'Invalid photo selection. Check the order and six-photo limit.';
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
      return 'Photo upload failed. Please try again.';
    }
  }

  let saved: Painting;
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
      .select('id,title,medium,description,width,height,depth,price_cents,availability,visibility,featured,collection_id,revision,photo_ids')
      .single();

    if (error || data?.id !== id || !data.revision || !Array.isArray(data.photo_ids)) {
      if (error && /^(22|23|42)[0-9A-Z]{3}$/.test(error.code) && error.code !== '23505') {
        // PostgreSQL confirmed a data, constraint,
        // or access violation.
        await removePhoto(uploaded);
      } else {
        await reconcilePhoto(db, id, uploaded, removed);
      }

      return 'Unable to save the painting. Please try again.';
    }
    saved = { ...data, photo_path: null };
  } catch (error) {
    unstable_rethrow(error);
    await reconcilePhoto(db, id, uploaded, removed);
    return 'Unable to confirm the painting was saved.';
  }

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

    if (error || !data) return { error: 'Unable to load the painting. Please try again.' };
    if (data.revision !== revision) return { error: 'Painting changed. Reload before saving.' };
    snapshot = data;
  } catch (error) {
    unstable_rethrow(error);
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
