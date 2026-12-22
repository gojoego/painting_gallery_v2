'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { updateArtistProfile } from '@/lib/profile/artist-profile';
import type { SaveState as State } from '@/lib/profile/profile-save';

export async function saveProfile(_: State, form: FormData): Promise<State> {
  const input = form.get('display_name');
  const value = typeof input === 'string' ? input : '';
  const biography = form.get('biography');
  const expected = form.get('version');
  const version = typeof expected === 'string' ? expected : '';
  try {
    const result = await updateArtistProfile(value, version, biography);
    if (result.saved) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    unstable_rethrow(error);
    return { value, version, biography: typeof biography === 'string' ? biography : '', error: 'Could not confirm your changes. Please try again.' };
  }
}
