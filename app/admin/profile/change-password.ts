'use server';

import { report } from '@/lib/observability/report';
import { unstable_rethrow } from 'next/navigation';
import { requireArtist } from '@/lib/db';
import { getAuth } from '@/lib/auth/server';
import { newPassword } from '@/lib/auth/password';
import type { ActionState } from '../actions';

const failed = 'Unable to confirm the password change. Check your current password or try again later.';

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    await requireArtist();
    const currentPassword = form.get('currentPassword');
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 128) {
      return { error: 'Enter your current password.' };
    }
    const result = newPassword(form);
    if ('error' in result) return { error: result.error };
    if (currentPassword === result.password) return { error: 'Choose a different new password.' };

    const { data, error } = await getAuth().changePassword({
      currentPassword, newPassword: result.password, revokeOtherSessions: true,
    });
    if (error && error.status >= 500) report('auth.provider_failed');
    if (error || !data?.user) {
      return { error: error?.status === 429 ? 'Too many attempts. Wait before trying again.' : failed };
    }
    return { success: 'Password changed. Other sessions have been signed out.' };
  } catch (error) {
    unstable_rethrow(error);
    report('auth.provider_failed', error);
    return { error: failed };
  }
}
