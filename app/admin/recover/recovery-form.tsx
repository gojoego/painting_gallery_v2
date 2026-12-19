'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NewPasswordFields } from '../password-fields';
import { requestCode, resetPassword } from './actions';

export function RecoveryForm() {
  const [email, setEmail] = useState('');
  const [request, send, sending] = useActionState(requestCode, {});
  const [reset, submit, resetting] = useActionState(resetPassword, {});
  const busy = sending || resetting;
  return (
    <>
      <form action={send} className="admin-form">
        <label>Email
          <Input type="email" name="email" required maxLength={254} autoComplete="username"
            value={email} readOnly={busy} onChange={event => setEmail(event.target.value)} />
        </label>
        <Button disabled={busy}>{sending ? 'Requesting…' : request.success ? 'Request another code' : 'Send reset code'}</Button>
        {request.error && <p role="alert" className="error-message">{request.error}</p>}
        <p role="status" className="mt-4">{sending ? 'Requesting a code…' : request.success}</p>
      </form>
      {request.success && (
        <form action={submit} className="admin-form">
          <input type="hidden" name="email" value={email} />
          <fieldset disabled={busy}>
            <label>Reset code
              <Input name="otp" required maxLength={32} autoComplete="one-time-code" inputMode="numeric" />
            </label>
            <NewPasswordFields />
            <Button>{resetting ? 'Resetting…' : 'Reset password'}</Button>
          </fieldset>
          {reset.error && <p role="alert" className="error-message">{reset.error}</p>}
        </form>
      )}
    </>
  );
}
