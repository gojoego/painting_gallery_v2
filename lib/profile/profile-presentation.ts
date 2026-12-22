export async function profilePresentation(
  read: () => Promise<{ display_name: string; biography: string } | null>,
) {
  try {
    const profile = await read();
    if (profile?.display_name.trim()) {
      return { name: profile.display_name, brand: profile.display_name, biography: profile.biography };
    }
  } catch {
    // Only the optional public credit is unavailable. Never invent an artist.
  }
  return { name: null, brand: 'The Gallery', biography: '' };
}
