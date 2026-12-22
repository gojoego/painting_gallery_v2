/* eslint-disable @next/next/no-img-element */
import { type DragEvent, useEffect, useRef, useState } from 'react';
import { maxPhotos } from '@/lib/paintings/photos';
import { formats, maxPhotoBytes, photoSizeError, photoSizeLimit } from '@/lib/paintings/painting-upload';
import { preparePhoto, PhotoError, originalLimit } from '@/lib/paintings/prepare-painting-photo';
import { Button } from '@/components/ui/button';
import { type EditablePainting, titleOf } from '@/lib/paintings/painting';

export function photoError(file: File, original = false) {
  if (!file.size) return 'Choose a non-empty image.';
  if (!formats.has(file.type)) return 'Use a JPEG, PNG, or WebP photo.';
  if (original) return file.size > originalLimit ? 'Choose an original up to 20 MiB.' : undefined;
  if (file.size > maxPhotoBytes) return photoSizeError;
}

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
}

function Preview({ file, reject }: { file: File; reject: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    image.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <img ref={image} onError={reject} className="editor-preview" alt="Preview of selected image" />;
}

function attach(control: HTMLInputElement, file: File) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  control.files = transfer.files;
}

export type PhotoSelection =
  | { status: 'preparing'; original: File }
  | { status: 'ready'; original: File; upload: File }
  | { status: 'rejected'; original: File; error: string }
  | null;

export function PaintingImage({ painting, selection, setSelection, setReordered }: {
  painting: EditablePainting;
  selection: PhotoSelection;
  setSelection: (next: PhotoSelection) => void;
  setReordered: (changed: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const file = selection?.original;
  const ready = selection?.status === 'ready' ? selection.upload : undefined;
  const error = selection?.status === 'rejected' ? selection.error : undefined;

  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState('');
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const saved = painting.photo_ids ?? [];
  const [order, setOrder] = useState<string[]>();
  const images = order ?? saved;
  const [target, setTarget] = useState<string>();
  const destination = target ?? images[0] ?? 'add';
  const replacing = destination !== 'add';
  const cancelLabel = replacing ? 'Cancel replacement' : 'Remove selection';
  const selectionLabel = error ? 'Rejected image'
    : !ready ? 'Preparing image...'
    : replacing ? 'Replacement image (unsaved)' : 'Selected image (unsaved)';

  function arrange(next: string[]) {
    setOrder(next);
    setReordered(next.join() !== saved.join());
    setTarget(undefined);
  }

  function move(index: number, to: number) {
    const next = [...images];
    next.splice(to, 0, ...next.splice(index, 1));
    arrange(next);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const control = input.current!;
    if (control.matches(':disabled')) return;
    const { files, items } = event.dataTransfer;
    if (files.length !== 1 || items.length !== 1 || items[0].webkitGetAsEntry?.()?.isDirectory) {
      setDropError('Drop one image file at a time. Folders and links are not supported.');
      return;
    }
    control.files = files;
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function reset() {
    job.current?.abort();
    input.current!.value = '';
    setDropError('');
  }

  function reject(original: File, error: string) {
    input.current!.value = '';
    setSelection({ status: 'rejected', original, error });
  }

  async function select(control: HTMLInputElement) {
    const next = control.files?.[0];
    if (!next) {
      if (ready) attach(control, ready);
      return;
    }
    reset();
    setSelection({ status: 'preparing', original: next });
    const problem = photoError(next, true);
    if (problem) return reject(next, problem);

    const task = new AbortController();
    job.current = task;
    try {
      const result = await preparePhoto(next, task.signal);
      if (task.signal.aborted) return;
      attach(control, result);
      setSelection({ status: 'ready', original: next, upload: result });
    } catch (cause) {
      if (!task.signal.aborted) {
        reject(next, cause instanceof PhotoError ? cause.message : 'Unable to prepare this image. Try a smaller copy.');
      }
    }
  }

  function remove() {
    reset();
    setSelection(null);
    choose.current?.focus();
  }

  return (
    <div className="min-w-0" onDrop={drop}
      onDragOver={event => {
        event.preventDefault();
        if (!input.current?.matches(':disabled')) setDragging(true);
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}>
      <h2>Photographs · {images.length} of {maxPhotos}</h2>
      <p className="muted">Save one upload at a time. Changes to the order and removals take effect when you save.</p>
      {images.map((image, index) => (
        <div key={image} className="mb-5">
          <input type="hidden" name="photoId" value={image} />
          <h3>{index === 0 ? 'Primary photograph' : `Photograph ${index + 1}`}</h3>
          <img className={index ? 'mb-2 h-32 w-full bg-stone-100 object-contain' : 'editor-preview'}
            src={`/artwork/${painting.id}?photo=${image}`} alt={titleOf(painting)} />
          <div role="group" aria-label={`Photograph ${index + 1}`} className="flex flex-wrap gap-2">
            {index > 0 && <Button type="button" variant="outline" disabled={!!file} onClick={() => move(index, 0)}>Make primary</Button>}
            {index > 1 && <Button type="button" variant="outline" disabled={!!file} onClick={() => move(index, index - 1)}>Move up</Button>}
            {index > 0 && index < images.length - 1 && <Button type="button" variant="outline" disabled={!!file} onClick={() => move(index, index + 1)}>Move down</Button>}
            <Button type="button" variant="outline" disabled={!!file}
              onClick={() => arrange(images.filter(id => id !== image))}>Remove photo</Button>
          </div>
        </div>
      ))}
      {saved.filter(id => !images.includes(id)).map(id => <input key={id} type="hidden" name="removedId" value={id} />)}
      {images.join() !== saved.join() && (
        <p role="status">Photo changes pending. <button type="button" className="underline" disabled={!!file}
          onClick={() => arrange(saved)}>Undo photo changes</button></p>
      )}
      {images.length > 0 && <label>Next upload
        <select name="target" value={destination} onChange={event => setTarget(event.target.value)}>
          {images.length < maxPhotos && <option value="add">Add another photograph</option>}
          {images.map((id, i) => <option key={id} value={id}>{i ? `Replace photograph ${i + 1}` : 'Replace primary photograph'}</option>)}
        </select>
      </label>}
      <input hidden ref={input} name="photo" type="file" accept={[...formats.keys()].join(',')}
        onChange={event => select(event.currentTarget)} />
      <div className={`rounded-md border border-dashed p-4 ${dragging
        ? 'border-olive-800 bg-[#edeee6] ring-2 ring-[#676c46]' : 'border-stone-400'}`}>
        <p className="mb-3">{dragging ? 'Drop image here' : 'Drag and drop an image here'}</p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" ref={choose} variant="outline" aria-describedby={error ? 'photo-error photo-help' : 'photo-help'}
            onClick={() => input.current?.click()}>
            {file ? 'Change image' : 'Choose image'}
          </Button>
          {file && <Button type="button" variant="outline" onClick={remove}>{cancelLabel}</Button>}
        </div>
        {dropError && <p role="alert" className="error-message">{dropError}</p>}
      </div>
      <p id="photo-help" className="muted">One JPEG, PNG, or WebP, up to 20 MiB and 40 megapixels. Images over {photoSizeLimit} are optimized here before upload. Photos stay private until published.</p>
      <div aria-live="polite">
        {file && <>
          <h3>{selectionLabel}</h3>
          <p className="mb-3">
            <bdi className="block truncate" title={file.name}>{file.name}</bdi>
            <span>{formats.get(file.type) ?? 'Unsupported format'} · {fileSize(file.size)}</span>
            {ready && ready !== file && <span className="block">
              Optimized: {formats.get(ready.type)} · {fileSize(ready.size)}
            </span>}
          </p>
          {error ? (
            <p id="photo-error" role="alert" className="error-message">
              {error} Choose “Change image” to try again or “{cancelLabel}” to discard this file.
            </p>
          ) : ready && <Preview file={ready} reject={() => reject(file, 'Cannot display this image.')} />}
        </>}
      </div>
    </div>
  );
}
