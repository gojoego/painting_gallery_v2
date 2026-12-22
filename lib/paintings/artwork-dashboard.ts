import type { Painting } from './painting';

export type Artwork = Pick<Painting, 'id' | 'collection_id' | 'medium' | 'visibility' | 'availability' | 'price_cents'> & {
  title: string;
  created_at: string;
};

export const initialFilters = {
  collection: '', search: '', visibility: '', availability: '', sort: 'newest',
};

const titles = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function matchingArtworks<T extends Artwork>(items: T[], filters: typeof initialFilters) {
  const query = filters.search.trim().toLowerCase();
  const { visibility, availability, sort } = filters;
  return items.filter(item =>
    (!filters.collection || filters.collection === (item.collection_id ?? 'none')) &&
    (!visibility || item.visibility === visibility) &&
    (!availability || item.availability === availability) &&
    (!query || item.title.toLowerCase().includes(query) || item.medium?.toLowerCase().includes(query))
  ).sort((a, b) => {
    // Keep the server's newest-first order for equal titles and prices.
    if (sort === 'az' || sort === 'za') {
      return titles.compare(a.title, b.title) * (sort === 'az' ? 1 : -1);
    }
    if (sort === 'low' || sort === 'high') {
      if (a.price_cents === null) return b.price_cents === null ? 0 : 1;
      if (b.price_cents === null) return -1;
      return (a.price_cents - b.price_cents) * (sort === 'low' ? 1 : -1);
    }
    return sort === 'oldest' ? Date.parse(a.created_at) - Date.parse(b.created_at) : 0;
  });
}
