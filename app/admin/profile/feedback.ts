type Result = { value: string; saved?: boolean };
export type Draft = { result: Result; value: string };

export function profileFeedback(result: Result, draft: Draft | undefined, pending: boolean) {
  // Each action response replaces the draft, even when the saved text repeats.
  const value = draft?.result === result ? draft.value : result.value;
  return { value, showSaved: !!result.saved && !pending && value === result.value };
}
