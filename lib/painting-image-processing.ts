import 'server-only';
import sharp from 'sharp';
import { unstable_rethrow } from 'next/navigation';
import { maxPhotoBytes, photoSizeError } from '@/lib/painting-upload';

type ProcessedPhoto =
  | { ok: true; bytes: Buffer | null }
  | { ok: false; error: string };

async function encodePhoto(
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

export async function processPhoto(form: FormData): Promise<ProcessedPhoto> {
  try {
    if (form.getAll('photo').length > 1) return { ok: false, error: 'Choose one photo per save.' };
    return await encodePhoto(form.get('photo'));
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: 'Unable to process the photo. Choose a valid image and try again.' };
  }
}
