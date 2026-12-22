import type { Painting } from '../paintings/painting';

// Input follows public gallery order. Keep the familiar three-card fallback.
export function homepageSelection<T extends Pick<Painting, 'visibility' | 'featured'>>(items: T[]) {
  const published = items.filter(p => p.visibility === 'published');
  const picks = published.filter(p => p.featured);
  return (picks.length ? picks : published).slice(0, 3);
}
