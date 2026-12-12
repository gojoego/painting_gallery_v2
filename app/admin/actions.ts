
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import sharp from 'sharp';
import { z } from 'zod';
import { auth } from '@/lib/auth/server';
import { requireArtist } from '@/lib/supabase';
import { paintingSchema, canPublish } from '@/lib/painting';

export type ActionState = {
  error?: string;
  success?: string;
};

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

  const { error } = await auth.signIn.email({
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
  await auth.signOut();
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
  const maxSize = 3 * 1024 * 1024;

  if (!(file instanceof File) || file.size === 0) {
    return { ok: true, bytes: null };
  }

  if (file.size > maxSize) {
    return { ok: false, error: 'Choose a photo under 3 MB.' };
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

  if (bytes.length > maxSize) {
    return {
      ok: false,
      error: 'This photo is too large after processing. Choose a smaller image.',
    };
  }

  return { ok: true, bytes };
}

async function removePhoto(
  db: Database,
  path: string | null
) {
  if (path) {
    await db.storage.from('paintings').remove([path]);
  }
}

async function persistPainting(
  db: Database,
  id: string,
  painting: PaintingValues,
  existingPhoto: string | null,
  file: FormDataEntryValue | null
): Promise<string | null> {
  let photoPath = existingPhoto;
  let uploaded: string | null = null;

  try {
    const photo = await processPhoto(file);

    if (!photo.ok) {
      return photo.error;
    }

    if (photo.bytes) {
      uploaded = `${id}/${crypto.randomUUID()}.webp`;

      const { error } = await db.storage
        .from('paintings')
        .upload(uploaded, photo.bytes, {
          contentType: 'image/webp',
          upsert: false,
        });

      if (error) {
        return 'Photo upload failed. Please try again.';
      }

      photoPath = uploaded;
    }

    const { price, ...values } = painting;

    if (
      values.visibility === 'published' &&
      !canPublish({ ...values, photo_path: photoPath })
    ) {
      await removePhoto(db, uploaded);

      return 'Publishing requires a photo and positive width and height in inches. Save a draft to keep incomplete work.';
    }

    const { error } = await db
      .from('paintings')
      .update({
        ...values,
        price_cents: price,
        photo_path: photoPath,
      })
      .eq('id', id)
      .select('id')
      .single();

    if (error) {
      await removePhoto(db, uploaded);

      return 'Unable to save the painting. Your previous version is unchanged. Please try again.';
    }

    if (uploaded) {
      await removePhoto(db, existingPhoto);
    }

    return null;
  } catch {
    await removePhoto(db, uploaded);

    return 'Unable to process the photo. Choose a valid JPEG, PNG, or WebP and try again.';
  }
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
): Promise<ActionState> {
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

  const { data: existing, error: readError } = await db
    .from('paintings')
    .select('photo_path')
    .eq('id', id)
    .single();

  if (readError || !existing) {
    return { error: 'Painting not found.' };
  }

  const error = await persistPainting(
    db,
    id,
    parsed.data,
    existing.photo_path,
    form.get('photo')
  );

  if (error) {
    return { error };
  }

  revalidatePath('/', 'layout');

  return {
    success: getSuccessMessage(parsed.data.visibility),
  };
}
