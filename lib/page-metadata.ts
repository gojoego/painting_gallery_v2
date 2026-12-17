import { artistProfile } from './artist-profile';
import { pageTitle } from './page-title';

export async function pageMetadata(page: string) {
  const artist = await artistProfile();
  return { title: pageTitle(artist.display_name, page) };
}

export async function adminMetadata(page: string) {
  return { ...await pageMetadata(page), robots: { index: false, follow: false } };
}
