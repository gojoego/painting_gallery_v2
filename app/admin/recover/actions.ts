'use server';

import { report } from '@/lib/observability/report';
import { redirect, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { getAuth } from '@/lib/auth/server';
import { newPassword } from '@/lib/auth/password';
import type { ActionState } from '../actions';

// @neon/auth 0.8.2 exposes these server endpoints but infers the plugin as unknown.
// Limit the adapter to the two installed endpoints and check the reset response.
function recoveryApi() {
  return getAuth().emailOtp as {
    sendVerificationOtp(input: { email: string; type: 'forget-password' }): Promise<unknown>;
    resetPassword(input: { email: string; otp: string; password: string }): Promise<unknown>;
  };
}

const response = z.object({
  data: z.object({ success: z.boolean() }).nullable(),
  error: z.object({ status: z.number() }).nullable(),
});

const sent = 'If this address has an account, check your inbox and spam folder for a reset code. Wait before requesting another code.';
const invalid = 'The code is incorrect, expired or already used. Check the email or request a new code.';
const retry = 'Unable to reset your password. Wait a few minutes and try again.';

function address(form: FormData) {
  return z.string().trim().max(254).pipe(z.email()).safeParse(form.get('email'));
}

export async function requestCode(_: ActionState, form: FormData): Promise<ActionState> {
  const email = address(form);
  if (!email.success) return { error: 'Enter a valid email address.' };
  // Account, delivery and throttling responses must not disclose membership.
  try {
    const result = await recoveryApi().sendVerificationOtp({ email: email.data, type: 'forget-password' });
    const status = z.object({ error: z.object({ status: z.number() }) }).safeParse(result);
    if (status.success && status.data.error.status >= 500) report('auth.recovery_failed');
  } catch (error) {
    unstable_rethrow(error);
    report('auth.recovery_failed', error);
  }
  return { success: sent };
}

export async function resetPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const email = address(form);
  const otp = form.get('otp');
  if (!email.success || typeof otp !== 'string' || !otp.trim() || otp.length > 32) return { error: invalid };
  const result = newPassword(form);
  if ('error' in result) return { error: result.error };
  try {
    // Neon verifies and consumes the code as part of the reset.
    const { data, error } = response.parse(await recoveryApi().resetPassword({
      email: email.data, otp: otp.trim(), password: result.password,
    }));
    if (error && error.status >= 500) report('auth.recovery_failed');
    if (error || !data?.success) {
      return { error: error && (error.status === 429 || error.status >= 500) ? retry : invalid };
    }
  } catch (error) {
    unstable_rethrow(error);
    report('auth.recovery_failed', error);
    return { error: retry };
  }
  redirect('/admin/login?reset=1');
}
