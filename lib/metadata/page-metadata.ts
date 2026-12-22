import { publicProfile } from '../profile/artist-profile';
import { pageTitle } from './page-title';

export async function pageMetadata(page: string) {
  const artist = await publicProfile();
  return { title: pageTitle(artist.brand, page) };
}

export async function adminMetadata(page: string) {
  return { ...await pageMetadata(page), robots: { index: false, follow: false } };
}
