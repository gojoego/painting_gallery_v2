'use client';

import { profileFeedback, type Draft } from './feedback';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveProfile } from './actions';

export function ProfileForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(saveProfile, { value: name });
  const [draft, setDraft] = useState<Draft>();
  const { value, showSaved } = profileFeedback(state, draft, pending);
  return (
    <form action={action} className="admin-form max-w-lg" noValidate>
      <label>
        Display name <span>(up to 80 characters)</span>
        <Input name="display_name" required readOnly={pending}
          value={value}
          onChange={event => setDraft({ result: state, value: event.target.value })} aria-invalid={!!state.error}
          aria-describedby={state.error ? 'profile-error' : undefined} />
      </label>
      {state.error && <p id="profile-error" role="alert">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save changes'}
      </Button>
      <p role="status">{showSaved && 'Changes saved.'}</p>
    </form>
  );
}
