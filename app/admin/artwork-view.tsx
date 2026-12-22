'use client';

import { useSyncExternalStore, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { initialFilters, matchingArtworks, type Artwork } from '@/lib/paintings/artwork-dashboard';
import { Button } from '@/components/ui/button';

type View = 'grid' | 'list';
const preferenceKey = 'studio.artworkView';

function readView(): View {
  try {
    return localStorage.getItem(preferenceKey) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  window.addEventListener(preferenceKey, update);
  return () => {
    window.removeEventListener('storage', update);
    window.removeEventListener(preferenceKey, update);
  };
}

export function ArtworkView({ create, items, collections, children }: {
  create: ReactNode;
  collections: { id: string; name: string }[];
  items: (Artwork & { card: ReactNode })[];
  children: ReactNode;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const matches = matchingArtworks(items, filters);
  const stored = useSyncExternalStore(subscribe, readView, (): View => 'grid');
  const [override, setOverride] = useState<View>();
  const view = override ?? stored;

  function select(next: View) {
    try {
      localStorage.setItem(preferenceKey, next);
      // Native storage events only fire in other tabs.
      window.dispatchEvent(new Event(preferenceKey));
      setOverride(undefined);
    } catch {
      setOverride(next);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {create}
        <div role="group" aria-label="Artwork view" className="flex gap-2">
          {(['grid', 'list'] as const).map(option => (
            <Button key={option} type="button" aria-pressed={view === option}
              variant={view === option ? 'default' : 'outline'}
              className="px-3" onClick={() => select(option)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d={option === 'grid'
                  ? 'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z'
                  : 'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'} />
              </svg>
              {option === 'grid' ? 'Grid' : 'List'}
            </Button>
          ))}
        </div>
      </div>
      {items.length > 0 && (
        <div className="studio-filters">
          <label>Search paintings
            <Input type="search" placeholder="Title or medium" value={filters.search}
              onChange={event => setFilters({ ...filters, search: event.target.value })} />
          </label>
          <label>Visibility
            <select value={filters.visibility} onChange={event => setFilters({ ...filters, visibility: event.target.value })}>
              <option value="">All</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="hidden">Hidden</option>
            </select>
          </label>
          <label>Availability
            <select value={filters.availability} onChange={event => setFilters({ ...filters, availability: event.target.value })}>
              <option value="">All</option>
              <option value="available">Available</option>
              <option value="sold">Sold</option>
            </select>
          </label>
          <label>Sort by
            <select value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="az">Title A–Z</option>
              <option value="za">Title Z–A</option>
              <option value="low">Price low to high</option>
              <option value="high">Price high to low</option>
            </select>
          </label>
          <label>Collection
            <select value={filters.collection} onChange={event => setFilters({ ...filters, collection: event.target.value })}>
              <option value="">All</option>
              <option value="none">Unassigned</option>
              {collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <Button type="button" variant="outline" onClick={() => setFilters(initialFilters)}>Reset filters</Button>
        </div>
      )}
      <p role="status" className="mt-5 text-sm">
        {matches.length} {matches.length === 1 ? 'painting' : 'paintings'}
      </p>
      <div className={view === 'grid' ? 'studio-grid' : 'admin-list'}>
        {!items.length ? children : matches.length ? matches.map(item => item.card) : (
          <div className="empty-state">
            <h2>No matching paintings</h2>
            <p>Try a different title or medium, or reset the filters.</p>
          </div>
        )}
      </div>
    </>
  );
}
