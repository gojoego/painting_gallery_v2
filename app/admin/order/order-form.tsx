'use client';

import Image from 'next/image';
import { useActionState, useRef, useState } from 'react';
import { titleOf } from '@/lib/paintings/painting';
import { Button } from '@/components/ui/button';
import { UnsavedChanges } from '../unsaved-changes';
import { saveOrder } from './actions';

type Item = { id: string; title: string | null; revision: string };

export function OrderForm({ items, saved }: { items: Item[]; saved: boolean }) {
  const [rows, setRows] = useState(items);
  const [result, action, pending] = useActionState(saveOrder, {});
  const [notice, setNotice] = useState('');
  const dragged = useRef<string | null>(null);
  const dirty = rows.some((item, i) => item.id !== items[i].id);
  function move(from: number, to: number) {
    if (pending || from < 0 || from === to || to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setRows(next);
    setNotice(`${titleOf(item)} moved to position ${to + 1} of ${rows.length}.`);
  }
  return (
    <form action={action}>
      <UnsavedChanges dirty={dirty} saving={pending} />
      <p role="status" className="wrap-anywhere">{notice || (saved && 'Gallery order saved.')}</p>
      {items.map(p => <input key={p.id} type="hidden" name="revision" value={p.revision} />)}
      <ol>
        {rows.map((item, i) => (
          <li key={item.id} draggable={!pending} className="flex flex-wrap items-center gap-3 border-b border-stone-300 py-4"
            onDragStart={event => {
              dragged.current = item.id;
              event.dataTransfer.setData('text/plain', item.id);
            }}
            onDragEnd={() => { dragged.current = null; }}
            onDragOver={event => event.preventDefault()}
            onDrop={event => {
              event.preventDefault();
              move(rows.findIndex(row => row.id === dragged.current), i);
              dragged.current = null;
            }}>
            <input type="hidden" name="painting" value={item.id} />
            <Image unoptimized draggable={false} width={72} height={72} alt="" className="size-18 object-contain"
              src={`/artwork/${item.id}`} />
            <span className="flex-1 wrap-anywhere font-serif text-xl">{i + 1}. {titleOf(item)}</span>
            <div role="group" aria-label={titleOf(item)} className="flex gap-2 max-sm:w-full">
              <Button type="button" variant="outline" disabled={pending || i === 0} onClick={() => move(i, i - 1)}>Move up</Button>
              <Button type="button" variant="outline" disabled={pending || i === rows.length - 1} onClick={() => move(i, i + 1)}>Move down</Button>
            </div>
          </li>
        ))}
      </ol>
      {result.error && <p role="alert" className="error-message">{result.error}</p>}
      <Button className="mt-6" disabled={!dirty || pending}>{pending ? 'Saving…' : 'Save gallery order'}</Button>
    </form>
  );
}
