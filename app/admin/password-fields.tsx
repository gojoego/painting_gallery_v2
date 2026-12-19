'use client';

import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { passwordHint } from '@/lib/auth/password';

export function PasswordField({ name, label }: { name: string; label: string }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const current = name === 'currentPassword';
  return (
    <div className="mb-4">
      <label className="mb-0!" htmlFor={id}>{label}</label>
      <div className="flex items-baseline gap-3">
        <Input id={id} name={name} className="min-w-0" required type={visible ? 'text' : 'password'}
          minLength={current ? 1 : 8} maxLength={128}
          autoComplete={current ? 'current-password' : 'new-password'} />
        <button type="button" className="min-h-11 min-w-14 underline" aria-controls={id}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
      </div>
    </div>
  );
}

export function NewPasswordFields() {
  return (
    <>
      <p className="muted">{passwordHint}</p>
      <PasswordField name="newPassword" label="New password" />
      <PasswordField name="confirmation" label="Confirm new password" />
    </>
  );
}
