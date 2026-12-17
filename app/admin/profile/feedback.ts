type Fields = { value: string; biography: string };
type Result = Fields & { saved?: boolean };
export type Draft = Fields & { result: Result };

export function profileFeedback(result: Result, draft: Draft | undefined, pending: boolean) {
  // Each action response replaces the draft, even when the saved text repeats.
  const { value, biography } = draft?.result === result ? draft : result;
  const unchanged = value === result.value && biography === result.biography;
  return { value, biography, showSaved: !!result.saved && !pending && unchanged };
}
