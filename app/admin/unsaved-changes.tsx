'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

export function UnsavedChanges({ dirty, saving }: { dirty: boolean; saving: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const destination = useRef('');
  const active = dirty || saving;

  useEffect(() => {
    if (!active) return;
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    // Handle ordinary same-tab links, including the shared header and footer.
    function follow(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
          event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') ||
          (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname &&
          url.search === location.search && url.hash)) return;
      event.preventDefault();
      destination.current = url.href;
      dialog.current?.showModal();
    }
    function release() {
      window.removeEventListener('beforeunload', unload);
      dialog.current?.close();
    }
    function discard() {
      release();
      location.assign(destination.current);
    }
    const element = dialog.current!;
    document.addEventListener('click', follow, true);
    window.addEventListener('beforeunload', unload);
    window.addEventListener('studio:signed-out', release);
    element.addEventListener('discard', discard);
    return () => {
      document.removeEventListener('click', follow, true);
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('studio:signed-out', release);
      element.removeEventListener('discard', discard);
    };
  }, [active]);

  if (!active) return null;
  return (
    <>
      <p aria-live="polite" className="notice">
        {saving ? 'Saving changes…' : 'Unsaved changes'} · If your session expires, unsaved edits may be lost.
      </p>
      <dialog ref={dialog} aria-labelledby="leave-title" aria-describedby="leave-description"
        className="m-auto max-w-sm rounded-lg bg-white p-6 backdrop:bg-black/40">
        <h2 id="leave-title" className="text-2xl">Leave the editor?</h2>
        <p id="leave-description">{saving ? 'Wait for the save to finish before leaving.' : 'Leaving will discard your unsaved changes.'}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" onClick={() => dialog.current?.close()}>Continue editing</Button>
          <Button type="button" variant="outline" disabled={saving}
            onClick={() => dialog.current?.dispatchEvent(new Event('discard'))}>Discard changes</Button>
        </div>
      </dialog>
    </>
  );
}
