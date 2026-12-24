'use server';

import { log } from '@/lib/observability/logger';
import { newCorrelationId, report } from '@/lib/observability/report';
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireArtist } from '@/lib/db';
import { deletePaintingPhoto } from '@/lib/storage';
import type { ActionState } from './actions';

export async function deletePainting(id: string, revision: string, _: ActionState, form: FormData): Promise<ActionState> {
  const db = await requireArtist();
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(revision).success || form.get('confirm') !== 'delete') {
    return { error: 'Confirm deletion of a valid painting.' };
  }
  const changed = { error: 'This painting changed or was deleted. Reload before trying again.' };
  const unknown = { error: 'Deletion could not be confirmed. Check the dashboard before retrying.' };
  try {
    const { data, error } = await db.from('paintings').select('revision').eq('id', id).single();
    if (error || !data || data.revision !== revision) return changed;
  } catch (error) {
    unstable_rethrow(error);
    report('database.request_failed', error);
    return unknown;
  }

  let confirmed = false;
  try {
    const { data, error } = await db.from('paintings').delete()
      .eq('id', id).eq('revision', revision).select('id').single();
    confirmed = !error && data?.id === id;
  } catch (error) {
    unstable_rethrow(error);
    log('warn', 'painting.delete_uncertain');
  }
  if (!confirmed) {
    try {
      const { data, error } = await db.from('painting_lifecycle').select('deleted_revision')
        .eq('painting_id', id).single();
      if (error || !data) {
        log('warn', 'painting.delete_uncertain');
        return unknown;
      }
      if (data.deleted_revision !== revision) return changed;
    } catch (error) {
      unstable_rethrow(error);
      report('painting.delete_uncertain', error);
      return unknown;
    }
  }

  log('info', 'painting.deleted');
  revalidatePath('/', 'layout');
  const complete = await cleanup(db, id, revision);
  redirect(complete ? '/admin?deleted=yes' : '/admin?deleted=cleanup');
}

async function cleanup(db: Awaited<ReturnType<typeof requireArtist>>, work: string, version: string) {
  const correlationId = newCorrelationId();
  let complete = false;
  try {
    const { data, error } = await db.rpc('pending_cleanup', { work, version });
    if (error || !Array.isArray(data)) {
      if (error?.code !== '42501') report('database.request_failed', undefined, correlationId);
      return false;
    }
    // Storage deletion is idempotent. A lost acknowledgement leaves the key retryable.
    const results = await Promise.allSettled(data.map(async ({ photo_id, object_key }) => {
      await deletePaintingPhoto(object_key);
      return db.rpc('finish_cleanup', { work, version, photo: photo_id });
    }));
    for (const result of results) {
      if (result.status === 'rejected') report('storage.cleanup_failed', result.reason, correlationId);
      else if (result.value?.error && result.value.error.code !== '42501') report('database.request_failed', undefined, correlationId);
    }
    const receipt = await db.from('painting_lifecycle').select('pending_photos')
      .eq('painting_id', work).eq('deleted_revision', version).single();
    complete = !receipt.error && receipt.data?.pending_photos?.length === 0;
    return complete;
  } catch (error) {
    unstable_rethrow(error);
    report('storage.cleanup_failed', error, correlationId);
    return false;
  } finally {
    log(complete ? 'info' : 'warn', complete ? 'storage.cleanup_completed' : 'storage.cleanup_pending', { correlationId });
  }
}

export async function retryCleanup(work: string, version: string) {
  const db = await requireArtist();
  if (!z.uuid().safeParse(work).success || !z.uuid().safeParse(version).success) return;
  log('info', 'storage.cleanup_retry');
  const complete = await cleanup(db, work, version);
  revalidatePath('/admin');
  redirect(complete ? '/admin?cleanup=done' : '/admin?cleanup=pending');
}
