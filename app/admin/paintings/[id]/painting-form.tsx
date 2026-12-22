'use client';
import { UnsavedChanges } from '../../unsaved-changes';
import { PaintingImage, photoError, type PhotoSelection } from './painting-image';
import { useActionState, useState } from 'react';
import { savePainting, type ActionState } from '../../actions';
import { DeleteButton } from './delete-button';
import { titleOf, type EditablePainting } from '@/lib/paintings/painting';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Result = ActionState & { visibility?: string };

export function PaintingForm({ painting, collections = [] }: {
  painting: EditablePainting;
  collections?: { id: string; name: string }[];
}) {
  // Uncontrolled inputs and attachment IDs must keep the revision they were opened with.
  const [p, setBaseline] = useState(painting);
  const [reordered, setReordered] = useState(false);
  const [selection, setSelection] = useState<PhotoSelection>(null);
  const selected = selection !== null;
  const blocked = selected && selection.status !== 'ready';
  const [edited, setEdited] = useState(false);
  const [state, action, pending] = useActionState(
    async (_: Result, form: FormData): Promise<Result> => {
      // Reject oversized files before Next's request limit can abort the action.
      const photo = form.get('photo');
      const error = photo instanceof File && (photo.name || photo.size) ? photoError(photo) : undefined;
      const result: Awaited<ReturnType<typeof savePainting>> = error
        ? { error } : await savePainting(p.id, {}, form);
      if (result.saved) {
        setBaseline(result.saved);
        setEdited(false);
        setSelection(null);
        setReordered(false);
      }
      return {
        success: result.success,
        error: result.error,
        visibility: String(form.get('visibility') ?? ''),
      };
    },
    {},
  );

  return (
    <>
    <p className="eyebrow">PRIVATE STUDIO · {p.visibility}</p>
    <h1>{titleOf(p)}</h1>
    {/* React resets uncontrolled fields even when an action returns an error.
        Keep the original DOM (including FileList) until a confirmed save. */}
    <form action={action} className="admin-form" onReset={event => event.preventDefault()}
      onSubmit={event => { if (blocked) event.preventDefault(); }}
      onChange={event => {
        const fields = Array.from(event.currentTarget.elements);
        setEdited(fields.some(field => {
          if (field instanceof HTMLInputElement && field.type === 'checkbox') return field.checked !== field.defaultChecked;
          if (field instanceof HTMLSelectElement) {
            if (field.name === 'collection_id') return field.value !== (p.collection_id ?? '');
            return field.name === 'availability' && field.value !== p.availability;
          }
          if (field instanceof HTMLTextAreaElement) return field.value !== field.defaultValue;
          return field instanceof HTMLInputElement && field.type !== 'file' &&
            (field.validity.badInput || field.value !== field.defaultValue);
        }));
      }}>
      <UnsavedChanges dirty={edited || selected || reordered} saving={pending} />
      <fieldset key={p.revision} disabled={pending}>
        <input type="hidden" name="revision" value={p.revision} />
        <div className="editor-grid">
          <PaintingImage painting={p} selection={selection} setSelection={setSelection} setReordered={setReordered} />
          <div>
            <h2>The details</h2>
            <label>Title <span>(optional)</span>
              <Input name="title" maxLength={200} defaultValue={p.title ?? ''} placeholder="Untitled" />
            </label>
            <label>Medium <span>(optional)</span>
              <Input name="medium" maxLength={200} defaultValue={p.medium ?? ''} placeholder="e.g. Oil on canvas" />
            </label>
            <p>Dimensions in inches · required to publish</p>
            <div className="dimension-fields">
              {(['width', 'height', 'depth'] as const).map(key => (
                <label key={key}>{key}{key === 'depth' ? ' (optional)' : ''}
                  <Input name={key} type="number" min="0.001" max="10000" step="0.001" defaultValue={p[key] ?? ''} />
                </label>
              ))}
            </div>
            <label>Price in USD <span>(optional)</span>
              <Input name="price" inputMode="decimal" placeholder="e.g. 250.00"
                defaultValue={p.price_cents === null ? '' : (p.price_cents / 100).toFixed(2)} />
            </label>
            <label>Description <span>(optional)</span>
              <textarea name="description" maxLength={5000} rows={5} defaultValue={p.description ?? ''} />
            </label>
            <label>Collection or series
              <select name="collection_id" defaultValue={p.collection_id ?? ''}>
                <option value="">Unassigned</option>
                {collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Availability
              <select name="availability" defaultValue={p.availability}>
                <option value="available">Available</option>
                <option value="sold">Sold</option>
              </select>
            </label>
            <label>
              <input type="checkbox" name="featured" defaultChecked={p.featured} className="mr-2 size-4 accent-[#676c46]" />
              Featured on homepage when published
            </label>
            <p className="muted">The first three featured works in gallery order appear on the homepage.</p>
            <p className="muted">Sold paintings remain in the public gallery when published.</p>
          </div>
        </div>
        <div className="editor-actions">
          <Button disabled={blocked} name="visibility" value="draft" variant="outline">Save draft</Button>
          <Button disabled={blocked} name="visibility" value="hidden" variant="outline">Save & hide</Button>
          <Button disabled={blocked} name="visibility" value="published">Save & publish</Button>
        </div>
      </fieldset>
      <div aria-live="polite">
        {pending && <p>Saving your painting…</p>}
        {!pending && state.error && <p role="alert" className="error-message">
          {state.visibility && `Save attempt (${state.visibility}): `}{state.error}
        </p>}
        {!pending && !edited && !selected && !reordered && state.success && <p role="status" className="success-message">{state.success}</p>}
      </div>
    </form>
    <DeleteButton key={p.revision} id={p.id} revision={p.revision} title={titleOf(p)} />
    </>
  );
}
