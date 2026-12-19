const maxPhotoMiB = 4;
export const maxPhotoBytes = maxPhotoMiB * 1024 ** 2;
export const photoSizeLimit = `${maxPhotoMiB} MiB`;
export const photoSizeError = `Choose a photo up to ${photoSizeLimit}.`;
