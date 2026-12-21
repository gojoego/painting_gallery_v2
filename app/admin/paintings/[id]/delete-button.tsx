'use client';

import { useActionState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { deletePainting } from '../../delete-painting';

export function DeleteButton({ id, revision, title }: { id: string; revision: string; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState(deletePainting.bind(null, id, revision), {});
  return (
    <div className="mt-10 border-t border-stone-300 pt-6">
      <Button type="button" variant="outline" className="text-red-800"
        onClick={() => dialog.current?.showModal()}>Delete painting</Button>
      <dialog ref={dialog} aria-labelledby="delete-title" aria-describedby="delete-details"
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto max-w-sm rounded-lg bg-white p-6 backdrop:bg-black/40">
        <h2 id="delete-title" className="wrap-anywhere text-2xl">Delete “{title}”?</h2>
        <p id="delete-details">This permanently deletes the painting and its photographs. Unsaved edits will be lost.</p>
        <form action={action} className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</Button>
          <Button name="confirm" value="delete" disabled={pending} className="bg-red-800">
            {pending ? 'Deleting…' : 'Permanently delete'}
          </Button>
        </form>
        {result.error && <p role="alert" className="error-message">{result.error}</p>}
      </dialog>
    </div>
  );
}
