export function pageTitle(artist: string, page?: string) {
  return { absolute: page === undefined ? `${artist} — Original paintings` : `${page} | ${artist}` };
}
