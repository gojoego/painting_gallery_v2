'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { biographyLimit } from '@/lib/profile/biography';
import { profileFeedback, type Draft } from './feedback';
import { UnsavedChanges } from '../unsaved-changes';
import { saveProfile } from './actions';

type Props = { name: string; biography: string; version: string };

export function ProfileForm({ name, biography: initialBio, version }: Props) {
  const [baseline, setBaseline] = useState({ value: name, biography: initialBio });
  const [state, action, pending] = useActionState(async (...args: Parameters<typeof saveProfile>) => {
    const result = await saveProfile(...args);
    if (result.saved) setBaseline({ value: result.value, biography: result.biography });
    return result;
  }, {
    value: name, biography: initialBio, version,
  });
  const [draft, setDraft] = useState<Draft>();
  const { value, biography, showSaved } = profileFeedback(state, draft, pending);
  const count = Array.from(biography).length;
  const nameError = state.field === 'display_name';
  const bioError = state.field === 'biography';

  return (
    <form action={action} className="admin-form max-w-lg" noValidate>
      <UnsavedChanges dirty={value !== baseline.value || biography !== baseline.biography} saving={pending} />
      <input type="hidden" name="version" value={state.version} />
      <label>
        Display name <span>(up to 80 characters)</span>
        <Input name="display_name" required readOnly={pending}
          value={value}
          onChange={event => setDraft({ result: state, value: event.target.value, biography })}
          aria-invalid={nameError}
          aria-describedby={nameError ? 'profile-error' : undefined} />
      </label>
      <label htmlFor="biography">
        Biography
        <span id="bio-help" className="block">Appears on the public About page. Leave blank to omit it.</span>
        <textarea
          id="biography" name="biography" rows={10} readOnly={pending}
          className="block min-h-48 resize-y leading-relaxed! max-sm:text-base!"
          value={biography}
          onChange={event => setDraft({ result: state, value, biography: event.target.value })}
          aria-invalid={bioError || count > biographyLimit}
          aria-describedby={bioError ? 'bio-help bio-count profile-error' : 'bio-help bio-count'}
        />
        <span id="bio-count" className="block text-right">
          {count.toLocaleString('en-US')} / {biographyLimit.toLocaleString('en-US')} characters
        </span>
      </label>
      {state.error && <p id="profile-error" role="alert">{state.error}</p>}
      {state.conflict && (
        <div className="mb-4">
          {state.latest && (
            <>
              <p>Saved name: <bdi>{state.latest.display_name}</bdi></p>
              <p className="whitespace-pre-wrap wrap-anywhere">
                Saved biography: {state.latest.biography || '(empty)'}
              </p>
            </>
          )}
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
