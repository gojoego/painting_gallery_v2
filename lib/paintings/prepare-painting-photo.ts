import { maxPhotoEdge, pixelLimit, maxPhotoBytes } from './painting-upload';

export const originalLimit = 20 * 1024 ** 2;
export class PhotoError extends Error {}
const invalid = 'Cannot read this image. Choose a valid JPEG, PNG, or WebP.';

// Read dimensions before allocating a decoded bitmap. Fail closed on unfamiliar
// headers, animated containers or unusually long JPEG metadata.
function dimensions(data: DataView, type: string) {
  const byte = (i: number) => data.getUint8(i);
  const word = (i: number) => data.getUint16(i);
  const tag = (i: number) => data.getUint32(i);
  if (type === 'image/png' && tag(0) === 0x89504e47 && tag(4) === 0x0d0a1a0a && tag(12) === 0x49484452) {
    for (let i = 8; i + 8 <= data.byteLength; i += tag(i) + 12) {
      if (tag(i + 4) === 0x6163544c) break; // acTL
      if (tag(i + 4) === 0x49444154) return [tag(16), tag(20)]; // IDAT
    }
  }
  if (type === 'image/jpeg' && word(0) === 0xffd8) {
    let i = 2;
    while (byte(i++) === 0xff) {
      while (byte(i) === 0xff) i++;
      const marker = byte(i++);
      if (marker >= 0xc0 && marker <= 0xc2) return [word(i + 5), word(i + 3)];
      if (marker === 0xda || word(i) < 2) break;
      i += word(i);
    }
  }
  if (type === 'image/webp' && tag(0) === 0x52494646 && tag(8) === 0x57454250) {
    const little = (i: number) => data.getUint32(i, true);
    if (tag(12) === 0x56503820) { // VP8
      return [data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff];
    }
    if (tag(12) === 0x5650384c) { // VP8L
      const bits = little(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (tag(12) === 0x56503858 && !(byte(20) & 2)) { // static VP8X
      return [(little(24) & 0xffffff) + 1, (little(26) >>> 8) + 1];
    }
  }
  throw new PhotoError(invalid);
}

function checkSize(width: number, height: number) {
  if (!width || !height) throw new PhotoError(invalid);
  if (width * height > pixelLimit) throw new PhotoError('Choose an image of 40 megapixels or less.');
}

async function prepare(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  if (file.size > originalLimit) throw new PhotoError('Choose an original up to 20 MiB.');
  const header = await file.slice(0, 1024 ** 2).arrayBuffer();
  let size;
  try {
    size = dimensions(new DataView(header), file.type);
  } catch {
    throw new PhotoError(invalid);
  }
  checkSize(size[0], size[1]);
  signal.throwIfAborted();
  if (file.size <= maxPhotoBytes) return file;

  const canvas = document.createElement('canvas');
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      signal.throwIfAborted();
      const { width, height } = bitmap;
      checkSize(width, height);
      const scale = Math.min(1, maxPhotoEdge / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d', { colorSpace: 'srgb' });
      if (!context) throw new PhotoError(invalid);
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }

    // Only JPEG inputs are known to be opaque. PNG fallback preserves alpha.
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    for (const quality of [0.96, 0.92, 0.88]) {
      signal.throwIfAborted();
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
      if (!blob?.size || (blob.type !== type && blob.type !== 'image/png')) break;
      if (blob.size <= maxPhotoBytes) {
        return new File([blob], 'painting.' + blob.type.slice(6), { type: blob.type });
      }
      if (blob.type === 'image/png') break;
    }
    throw new PhotoError('Could not keep this image within 4 MiB at high quality. Choose a smaller copy.');
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// Native decodes cannot be interrupted. Serialize them so rapid changes
// never allocate multiple full-size bitmaps at once.
let idle = Promise.resolve();
export function preparePhoto(file: File, signal: AbortSignal) {
  const result = idle.then(() => prepare(file, signal));
  idle = result.then(() => {}, () => {});
  return result;
}
