/* eslint-disable @next/next/no-img-element */
import { type DragEvent, useEffect, useRef, useState } from 'react';
import { maxPhotoBytes, photoSizeError, photoSizeLimit } from '@/lib/painting-upload';
import { Button } from '@/components/ui/button';
import { type Painting, titleOf } from '@/lib/painting';

const formats = new Map([
  ['image/jpeg', 'JPEG'],
  ['image/png', 'PNG'],
  ['image/webp', 'WebP'],
]);

export function photoError(file: File) {
  if (!file.size) return 'Choose a non-empty image.';
  if (!formats.has(file.type)) return 'Use a JPEG, PNG, or WebP photo.';
  if (file.size > maxPhotoBytes) return photoSizeError;
}

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
}

function Preview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    image.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <img ref={image} className="editor-preview" alt="Preview of selected image" />;
}

export function PaintingImage({ painting }: { painting: Painting }) {
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const [file, setFile] = useState<File>();

  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState('');
  const error = file && photoError(file);
  const cancelLabel = painting.photo_path ? 'Cancel replacement' : 'Remove selection';
  const selectionLabel = error ? 'Rejected image'
    : painting.photo_path ? 'Replacement image (unsaved)' : 'Selected image (unsaved)';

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

  function select(control: HTMLInputElement) {
    const next = control.files?.[0];
    if (next) {
      setDropError('');
      setFile(next);
    } else if (file) {
      // Some pickers report cancellation as an empty change.
      const previous = new DataTransfer();
      previous.items.add(file);
      control.files = previous.files;
    }
  }

  function remove() {
    input.current!.value = '';
    setDropError('');
    setFile(undefined);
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
      <h2>Painting photo</h2>
      {painting.photo_path && <>
        <h3>Saved image</h3>
        <img className="editor-preview"
          src={`/artwork/${painting.id}?v=${encodeURIComponent(painting.photo_path)}`}
          alt={titleOf(painting)} />
      </>}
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
      <p id="photo-help"  className="muted">One JPEG, PNG, or WebP, up to {photoSizeLimit}. The full canvas is always shown. Photos stay private until published.</p>
      <div aria-live="polite">
        {file && <>
          <h3>{selectionLabel}</h3>
          <p className="mb-3">
            <bdi className="block truncate" title={file.name}>{file.name}</bdi>
            <span>{formats.get(file.type) ?? 'Unsupported format'} · {fileSize(file.size)}</span>
          </p>
          {error ? (
            <p id="photo-error" role="alert" className="error-message">
              {error} Choose “Change image” to try again or “{cancelLabel}” to discard this file.
            </p>
          ) : <Preview file={file} />}
        </>}
      </div>
    </div>
  );
}
