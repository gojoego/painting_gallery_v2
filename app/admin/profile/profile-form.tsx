'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveProfile } from './actions';

export function ProfileForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(saveProfile, { value: name });
  return (
    <form action={action} className="admin-form max-w-lg" noValidate>
      <label>
        Display name <span>(up to 80 characters)</span>
        <Input name="display_name" required readOnly={pending}
          defaultValue={state.value} aria-invalid={!!state.error}
          aria-describedby={state.error ? 'profile-error' : undefined} />
      </label>
      {state.error && <p id="profile-error" role="alert">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save changes'}
      </Button>
      <p role="status">{state.saved && !pending && 'Changes saved.'}</p>
    </form>
  );
}
