'use client';
/* eslint-disable @next/next/no-img-element */
import { useActionState, useState } from 'react';
import { savePainting, type ActionState } from '../../actions';
import { type Painting, titleOf } from '@/lib/painting';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Result = ActionState & { revision: number; visibility?: string };

export function PaintingForm({ painting: p }: { painting: Painting }) {
  const [edited, setEdited] = useState(false);
  const [state, action, pending] = useActionState(
    async (previous: Result, form: FormData): Promise<Result> => {
      setEdited(false);
      // Reject oversized files before Next's request limit can abort the action.
      const photo = form.get('photo');
      const result: ActionState = photo instanceof File && photo.size > 3 * 1024 * 1024
        ? { error: 'Choose a photo up to 3 MB.' }
        : await savePainting(p.id, {}, form);
      return {
        ...result,
        visibility: String(form.get('visibility') ?? ''),
        revision: previous.revision + (result.success ? 1 : 0),
      };
    },
    { revision: 0 },
  );

  return (
    // React resets uncontrolled fields even when an action returns an error.
    // Keep the original DOM (including FileList) until a confirmed save.
    <form action={action} className="admin-form" onReset={event => event.preventDefault()}
      onChange={() => setEdited(true)}>
      <fieldset key={state.revision} disabled={pending}>
        <div className="editor-grid">
          <div>
            <h2>Painting photo</h2>
            {p.photo_path && <img className="editor-preview"
              src={`/artwork/${p.id}?v=${encodeURIComponent(p.photo_path)}`} alt={titleOf(p)} />}
            <label>{p.photo_path ? 'Replace photo' : 'Upload photo'}
              <Input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
            <p className="muted">One JPEG, PNG, or WebP, up to 3 MB. The full canvas is always shown. Photos stay private until published.</p>
          </div>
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
            <label>Availability
              <select name="availability" defaultValue={p.availability}>
                <option value="available">Available</option>
                <option value="sold">Sold</option>
              </select>
            </label>
            <p className="muted">Sold paintings remain in the public gallery when published.</p>
          </div>
        </div>
        <div className="editor-actions">
          <Button name="visibility" value="draft" variant="outline">Save draft</Button>
          <Button name="visibility" value="hidden" variant="outline">Save & hide</Button>
          <Button name="visibility" value="published">Save & publish</Button>
        </div>
      </fieldset>
      <div aria-live="polite">
        {pending && <p>Saving your painting…</p>}
        {!pending && state.error && <p role="alert" className="error-message">
          {state.visibility && `Save attempt (${state.visibility}): `}{state.error}
        </p>}
        {!pending && !edited && state.success && <p role="status" className="success-message">{state.success}</p>}
      </div>
    </form>
  );
}
