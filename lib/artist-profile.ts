import 'server-only';
import { profilePresentation } from './profile-presentation';
import { cache } from 'react';
import { connection } from 'next/server';
import { publicDb, requireArtist } from './db';
import { validateDisplayName } from './display-name';

export type ArtistProfile = { display_name: string };

export const artistProfile = cache(async (): Promise<ArtistProfile> => {
  await connection();
  if (!process.env.NEON_DATA_API_URL || !process.env.NEON_AUTH_BASE_URL) {
    throw new Error('Artist profile service is not configured.');
  }
  const { data, error } = await publicDb().from('artist_profile')
    .select('display_name').eq('singleton', true).single();
  if (error || !data?.display_name) throw new Error('Unable to load artist profile.');
  return data;
});

export const publicProfile = cache(async () => {
  await connection();
  return profilePresentation(artistProfile);
});

export async function updateArtistProfile(input: unknown) {
  const db = await requireArtist();
  const result = validateDisplayName(input);
  if (result.error) return result;
  const { data, error } = await db.from('artist_profile')
    .update({ display_name: result.value }).eq('singleton', true)
    .select('display_name').single();
  if (error || !data) throw new Error('Unable to save artist profile.');
  return result;
}
