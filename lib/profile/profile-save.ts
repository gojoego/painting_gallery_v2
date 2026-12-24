import { validateBiography } from './biography';
import { validateDisplayName } from './display-name';

type ProfileFields = { display_name: string; biography: string };
export type ProfileRow = ProfileFields & { updated_at: string };
export type SaveState = {
  value: string;
  biography: string;
  field?: 'display_name' | 'biography';
  version: string;
  error?: string;
  saved?: boolean;
  conflict?: boolean;
  latest?: ProfileFields;
};

// Keep PostgreSQL microseconds intact. Date would truncate them to milliseconds.
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/;

export async function saveVersion(
  value: string,
  version: string,
  input: unknown,
  write: (fields: ProfileFields, expected: string) => Promise<ProfileRow[]>,
  readLatest: () => Promise<ProfileFields>,
  onUnconfirmed?: () => void,
): Promise<SaveState> {
  const attempt = { value, version, biography: typeof input === 'string' ? input : '' };
  const validated = validateDisplayName(value);
  if (validated.error) return { ...attempt, field: 'display_name', error: validated.error };
  const bio = validateBiography(input);
  if (bio.error) return { ...attempt, field: 'biography', error: bio.error };
  if (!timestamp.test(version)) {
    return { ...attempt, error: 'Reload the profile before saving.' };
  }
  try {
    const rows = await write({ display_name: validated.value, biography: bio.value }, version);
    if (rows.length === 0) {
      return {
        ...attempt, conflict: true,
        latest: await readLatest().catch(() => undefined),
        error: 'The profile changed since you opened it. Your edit was not applied. Review the saved profile before editing again.',
      };
    }
    const row = rows[0];
    if (rows.length === 1 && row.display_name === validated.value && row.biography === bio.value &&
        timestamp.test(row.updated_at) && row.updated_at !== version) {
      return { value: row.display_name, biography: row.biography, version: row.updated_at, saved: true };
    }
  } catch {
    // A lost response may follow a committed write. Never advance or retry here.
  }
  onUnconfirmed?.();
  return { ...attempt, error: 'Could not confirm the save. Reload to check the saved profile before trying again.' };
}
