'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Collection } from '@/lib/painting';
import { manageCollection } from './actions';

export function CollectionForm({ item }: { item?: Collection & { revision: string } }) {
  const [state, action, pending] = useActionState(manageCollection, {});
  return (
    <form action={action} className="admin-form max-w-xl border-t border-stone-300 pt-6"
      onReset={event => { if (!state.success) event.preventDefault(); }}>
      <fieldset disabled={pending}>
        <legend className="mb-3 wrap-anywhere font-serif text-xl">{item?.name ?? 'New collection'}</legend>
        {item && <>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="revision" value={item.revision} />
        </>}
        <label>Name<Input name="name" required maxLength={100} defaultValue={item?.name} /></label>
        <label>Description (optional)<textarea rows={3} name="description" maxLength={2000} defaultValue={item?.description ?? ''} /></label>
        <Button name="intent" value={item ? 'update' : 'create'}>{item ? 'Save changes' : 'Create collection'}</Button>
        {item && <details className="mt-4">
          <summary className="cursor-pointer">Remove collection</summary>
          <label><input type="checkbox" name="confirm" value="yes" /> Delete this collection and unassign its paintings. Paintings will be kept.</label>
          <Button variant="outline" name="intent" value="delete" formNoValidate>Delete collection</Button>
        </details>}
      </fieldset>
      {state.error && <p role="alert" className="error-message">{state.error}</p>}
      <p role="status">{pending ? 'Saving…' : state.success}</p>
    </form>
  );
}
