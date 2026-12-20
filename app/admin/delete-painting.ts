'use server';

import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireArtist } from '@/lib/db';
import { pathsOf } from '@/lib/photos';
import { deletePaintingPhoto } from '@/lib/storage';
import type { ActionState } from './actions';

export async function deletePainting(id: string, revision: string, _: ActionState, form: FormData): Promise<ActionState> {
  const db = await requireArtist();
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(revision).success || form.get('confirm') !== 'delete') {
    return { error: 'Confirm deletion of a valid painting.' };
  }
  const changed = { error: 'This painting changed or was deleted. Reload before trying again.' };
  const unknown = { error: 'Deletion could not be confirmed. Check the dashboard before retrying.' };
  let paths: string[];
  try {
    const { data, error } = await db.from('paintings').select('revision,photo_path,secondary_paths,photo_ids').eq('id', id).single();
    if (error || !data || data.revision !== revision) return changed;
    paths = pathsOf(data);
  } catch (error) {
    unstable_rethrow(error);
    return unknown;
  }

  let confirmed = false;
  try {
    const { data, error } = await db.from('paintings').delete()
      .eq('id', id).eq('revision', revision).select('id').single();
    confirmed = !error && data?.id === id;
  } catch (error) {
    unstable_rethrow(error);
  }
  if (!confirmed) {
    try {
      const { data, error } = await db.from('painting_lifecycle').select('deleted_revision')
        .eq('painting_id', id).single();
      if (error || !data) return unknown;
      if (data.deleted_revision !== revision) return changed;
    } catch (error) {
      unstable_rethrow(error);
      return unknown;
    }
  }

  revalidatePath('/', 'layout');
  const cleanup = await Promise.allSettled(paths.map(path => deletePaintingPhoto(path)));
  redirect(cleanup.some(result => result.status === 'rejected') ? '/admin?deleted=cleanup' : '/admin?deleted=yes');
}
