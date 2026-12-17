import { validateDisplayName } from './display-name';

export type ProfileRow = { display_name: string; updated_at: string };
export type SaveState = {
  value: string;
  version: string;
  error?: string;
  saved?: boolean;
  conflict?: boolean;
  latest?: string;
};

// Keep PostgreSQL microseconds intact. Date would truncate them to milliseconds.
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/;

export async function saveVersion(
  value: string,
  version: string,
  write: (name: string, expected: string) => Promise<ProfileRow[]>,
  readLatest: () => Promise<string>,
): Promise<SaveState> {
  const attempt = { value, version };
  const validated = validateDisplayName(value);
  if (validated.error) return { ...attempt, error: validated.error };
  if (!timestamp.test(version)) {
    return { ...attempt, error: 'Reload the profile before saving.' };
  }
  try {
    const rows = await write(validated.value, version);
    if (rows.length === 0) {
      return {
        ...attempt, conflict: true,
        latest: await readLatest().catch(() => undefined),
        error: 'The profile changed since you opened it. Your edit was not applied. Review the saved name before editing again.',
      };
    }
    const row = rows[0];
    if (rows.length === 1 && row.display_name === validated.value &&
        timestamp.test(row.updated_at) && row.updated_at !== version) {
      return { value: row.display_name, version: row.updated_at, saved: true };
    }
  } catch {
    // A lost response may follow a committed write. Never advance or retry here.
  }
  return { ...attempt, error: 'Could not confirm the save. Reload to check the saved name before trying again.' };
}
