import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialFilters, matchingArtworks, type Artwork } from '../lib/paintings/artwork-dashboard';
import { titleOf } from '../lib/paintings/painting';

function painting(id: string, title: string | null, price: number | null, day: number): Artwork {
  return {
    id, title: titleOf({ title }), price_cents: price, medium: null,
    created_at: new Date(Date.UTC(2026, 0, day)).toISOString(),
    visibility: 'draft', availability: 'available',
  };
}

const items: Artwork[] = [
  { ...painting('a', 'Sunset', 200, 4), medium: 'Oil on linen', visibility: 'published', availability: 'sold' },
  { ...painting('b', 'Bay', null, 3), medium: 'Oil on panel', visibility: 'published' },
  { ...painting('c', null, 0, 2), visibility: 'hidden' },
  painting('d', 'bay', 200, 1),
  painting('e', '   ', null, 1),
];
const ids = (filters: Partial<typeof initialFilters>) =>
  matchingArtworks(items, { ...initialFilters, ...filters }).map(item => item.id).join('');

test('matches displayed titles, untitled and partial medium with independent filters', () => {
  assert.equal(ids({ search: ' NsE ' }), 'a');
  assert.equal(ids({ search: 'UNTIT' }), 'ce');
  assert.equal(ids({ search: 'oil ON', visibility: 'published', availability: 'available' }), 'b');
  assert.equal(ids({ visibility: 'published', availability: 'sold' }), 'a');
  assert.equal(ids({ visibility: 'draft' }), 'de');
  assert.equal(ids({ visibility: 'hidden', availability: 'sold' }), '');
  assert.deepEqual(matchingArtworks([], initialFilters), []);
});

test('all orders preserve ties and keep unpriced paintings last without mutating the collection', () => {
  for (const [sort, expected] of Object.entries({
    newest: 'abcde', oldest: 'decba', az: 'bdace', za: 'ceabd', low: 'cadbe', high: 'adcbe',
  })) {
    assert.equal(ids({ sort }), expected, sort);
  }
  assert.equal(ids({ search: 'bay', sort: 'low' }), 'db');
  assert.equal(ids(initialFilters), 'abcde');
});
