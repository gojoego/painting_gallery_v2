'use client';

import { profileFeedback, type Draft } from './feedback';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveProfile } from './actions';

export function ProfileForm({ name, biography, version }: { name: string; biography: string; version: string }) {
  const [state, action, pending] = useActionState(saveProfile, { value: name, biography, version });
  const [draft, setDraft] = useState<Draft>();
  const { value, showSaved } = profileFeedback(state, draft, pending);
  return (
    <form action={action} className="admin-form max-w-lg" noValidate>
      <input type="hidden" name="version" value={state.version} />
      <input type="hidden" name="biography" value={state.biography} />
      <label>
        Display name <span>(up to 80 characters)</span>
        <Input name="display_name" required readOnly={pending}
          value={value}
          onChange={event => setDraft({ result: state, value: event.target.value })} aria-invalid={!!state.error}
          aria-describedby={state.error ? 'profile-error' : undefined} />
      </label>
      {state.error && <p id="profile-error" role="alert">{state.error}</p>}
      {state.conflict && (
        <div className="mb-4">
          {state.latest && <p>Saved name: <bdi>{state.latest.display_name}</bdi></p>}
          <a className="text-link" href="/admin/profile">Reload saved profile and discard this edit</a>
        </div>
      )}
      <Button type="submit" disabled={pending || state.conflict}>
        {pending ? 'Saving…' : 'Save changes'}
      </Button>
      <p role="status">{showSaved && 'Changes saved.'}</p>
    </form>
  );
}
