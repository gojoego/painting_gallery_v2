'use server';

import { log } from '@/lib/observability/logger';
import { report } from '@/lib/observability/report';
import { z } from 'zod';
import { requireArtist } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import type { ActionState } from '../actions';

const ids = z.array(z.uuid()).min(1).refine(values => new Set(values).size === values.length);

export async function saveOrder(_: ActionState, form: FormData): Promise<ActionState> {
  const db = await requireArtist();
  const expected = ids.safeParse(form.getAll('revision'));
  const desired = ids.safeParse(form.getAll('painting'));
  if (!expected.success || !desired.success || expected.data.length !== desired.data.length) {
    return { error: 'Invalid gallery order. Reload before trying again.' };
  }
  try {
    const { data, error } = await db.rpc('reorder_gallery', { expected: expected.data, desired: desired.data });
    if (error && error.code !== '42501') report('database.request_failed');
    if (!error && data === false) log('warn', 'gallery.revision_conflict');
    if (error || data !== true) return { error: 'Gallery changed or order could not be saved. Reload to see the latest order.' };
  } catch (error) {
    unstable_rethrow(error);
    report('database.request_failed', error);
    return { error: 'Unable to confirm the new order. Reload to check it.' };
  }
  log('info', 'gallery.reordered');
  revalidatePath('/', 'layout');
  redirect('/admin/order?saved=1');
}
