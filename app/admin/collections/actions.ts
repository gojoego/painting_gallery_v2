'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { requireArtist } from '@/lib/db';
import type { ActionState } from '../actions';

export type CollectionResult = ActionState & {
  saved?: { id: string; name: string; description: string | null; revision: string };
};

export async function manageCollection(_: ActionState, form: FormData): Promise<CollectionResult> {
  const db = await requireArtist();
  const intent = form.get('intent');
  const id = z.uuid().safeParse(form.get('id'));
  const revision = z.uuid().safeParse(form.get('revision'));
  const name = z.string().trim().min(1).max(100).safeParse(form.get('name'));
  const description = z.string().trim().max(2000).safeParse(form.get('description'));
  const stale = { error: 'Collection changed or unavailable. Copy your edits before reloading the saved collection.' };
  if (intent !== 'create' && (!id.success || !revision.success)) return stale;
  let saved: CollectionResult['saved'];
  try {
    const table = db.from('collections');
    if (intent === 'reload') {
      const { data, error } = await table.select('id,name,description,revision').eq('id', id.data!).single();
      return error || !data ? stale : { saved: data, success: 'Saved collection reloaded.' };
    }
    if (intent === 'delete') {
      if (form.get('confirm') !== 'yes') return { error: 'Confirm removal of this collection first.' };
      const { data, error } = await table.delete().eq('id', id.data!).eq('revision', revision.data!).select('id').single();
      if (error || data?.id !== id.data) return stale;
    } else {
      if (intent !== 'create' && intent !== 'update') return stale;
      if (!name.success || !description.success) return { error: 'Use a name of 1–100 characters and up to 2,000 characters for the description.' };
      const fields = { name: name.data, description: description.data || null, revision: crypto.randomUUID() };
      const query = intent === 'create' ? table.insert(fields)
        : table.update(fields).eq('id', id.data!).eq('revision', revision.data!);
      const { data, error } = await query.select('id').single();
      if (error?.code === '23505') return { error: 'A collection with this name already exists.' };
      if (error || !data) return stale;
      if (intent === 'update') saved = { id: data.id, ...fields };
    }
  } catch (error) {
    unstable_rethrow(error);
    return { error: 'Could not confirm the change. Reload before retrying.' };
  }
  revalidatePath('/', 'layout');
  return { saved, success: intent === 'delete' ? 'Collection removed. Paintings were kept.' : 'Collection saved.' };
}
