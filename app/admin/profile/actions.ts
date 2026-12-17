'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { updateArtistProfile } from '@/lib/artist-profile';

type State = { value: string; error?: string; saved?: boolean };

export async function saveProfile(_: State, form: FormData): Promise<State> {
  const input = form.get('display_name');
  const value = typeof input === 'string' ? input : '';
  try {
    const result = await updateArtistProfile(value);
    if (result.error) return { value, error: result.error };
    revalidatePath('/', 'layout');
    return { value: result.value, saved: true };
  } catch (error) {
    unstable_rethrow(error);
    return { value, error: 'Could not confirm your changes. Please try again.' };
  }
}
