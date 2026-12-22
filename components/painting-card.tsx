import type { GalleryCard } from '@/lib/gallery/gallery';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { dimensions, priceOf, titleOf } from '@/lib/paintings/painting';
export function PaintingCard({ painting: p, loading = 'eager' }: {
  painting: GalleryCard;
  loading?: 'eager' | 'lazy';
}) {
  const size = dimensions(p);
  const price = priceOf(p);
  return (
    <Link className="art-card" href={`/gallery/${p.id}`}>
      <div className="canvas">
        <img loading={loading} src={`/artwork/${p.id}`} alt={titleOf(p)} />
      </div>
      <div className="card-caption">
        <div>
          <h3>{titleOf(p)}</h3>
          {p.collection && <p className="wrap-anywhere">{p.collection.name}</p>}
          {p.medium && <p>{p.medium}</p>}
          {size && <p>{size}</p>}
        </div>
        <div className="card-price">
          <span className={p.availability === 'sold' ? 'sold' : ''}>
            {p.availability === 'sold' ? 'Sold' : 'Available'}
          </span>
          {price && <p>{price}</p>}
        </div>
      </div>
    </Link>
  );
}
