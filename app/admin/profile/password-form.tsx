'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { NewPasswordFields, PasswordField } from '../password-fields';
import { changePassword } from './change-password';

export function PasswordForm() {
  const [result, action, pending] = useActionState(changePassword, {});
  return (
    <section className="mt-12 max-w-lg border-t border-stone-300 pt-8" aria-labelledby="security-title">
      <h2 id="security-title" className="text-3xl">Account security</h2>
      <p>Change your own password and sign out other devices. Your shared artist profile stays the same.</p>
      <form action={action} className="admin-form">
        <fieldset disabled={pending} key={result.success ? 'changed' : 'editing'}>
          <PasswordField name="currentPassword" label="Current password" />
          <NewPasswordFields />
          <Button type="submit">{pending ? 'Changing password…' : 'Change password'}</Button>
        </fieldset>
        {!pending && result.error && <p className="error-message" role="alert">{result.error}</p>}
        <div role="status">
          {!pending && result.success && <p className="success-message">{result.success}</p>}
        </div>
      </form>
    </section>
  );
}
