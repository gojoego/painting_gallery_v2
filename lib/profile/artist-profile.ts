import { report } from '@/lib/observability/report';
import 'server-only';
import { profilePresentation } from './profile-presentation';
import { cache } from 'react';
import { connection } from 'next/server';
import { publicDb, requireArtist } from '../db';
import { saveVersion, type ProfileRow } from './profile-save';

export const artistProfile = cache(async (): Promise<ProfileRow> => {
  await connection();
  try {
    return await readProfile();
  } catch (error) {
    report('profile.read_failed', error);
    throw error;
  }
});

async function readProfile() {
  if (!process.env.NEON_DATA_API_URL || !process.env.NEON_AUTH_BASE_URL) {
    throw new Error('Artist profile service is not configured.');
  }
  const { data, error } = await publicDb().from('artist_profile')
    .select('display_name,biography,updated_at').eq('singleton', true).single();
  if (error || !data?.display_name || typeof data.biography !== 'string' || !data.updated_at) throw new Error('Unable to load artist profile.');
  return data;
}

export const publicProfile = cache(async () => {
  await connection();
  return profilePresentation(artistProfile);
});

export async function updateArtistProfile(value: string, version: string, biography: unknown) {
  const db = await requireArtist();
  return saveVersion(value, version, biography, async (fields, expected) => {
    const { data, error } = await db.rpc('update_artist_profile', {
      p_display_name: fields.display_name,
      p_biography: fields.biography,
      p_expected_version: expected,
    });
    if (error || !data) throw new Error('Unconfirmed profile update.');
    return data;
  }, async () => {
    const { data, error } = await db.from('artist_profile')
      .select('display_name,biography').eq('singleton', true).single();
    if (error || !data) throw new Error('Unable to read current profile.');
    return data;
  }, () => report('profile.save_failed'));
}
