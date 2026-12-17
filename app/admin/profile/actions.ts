'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { updateArtistProfile } from '@/lib/artist-profile';
import type { SaveState as State } from '@/lib/profile-save';

export async function saveProfile(_: State, form: FormData): Promise<State> {
  const input = form.get('display_name');
  const value = typeof input === 'string' ? input : '';
  const expected = form.get('version');
  const version = typeof expected === 'string' ? expected : '';
  try {
    const result = await updateArtistProfile(value, version);
    if (result.saved) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    unstable_rethrow(error);
    return { value, version, error: 'Could not confirm your changes. Please try again.' };
  }
}
