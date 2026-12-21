export const pixelLimit = 40_000_000;
export const maxPhotoEdge = 2400;
export const formats = new Map([
  ['image/jpeg', 'JPEG'],
  ['image/png', 'PNG'],
  ['image/webp', 'WebP'],
]);

const maxPhotoMiB = 4;
export const maxPhotoBytes = maxPhotoMiB * 1024 ** 2;
export const photoSizeLimit = `${maxPhotoMiB} MiB`;
export const photoSizeError = `Choose a photo up to ${photoSizeLimit}.`;
