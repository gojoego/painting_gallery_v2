import { pageMetadata } from '@/lib/metadata/page-metadata';
import { Photos } from './photos';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { publishedPaintingById } from '@/lib/gallery/gallery';
import { dimensions, priceOf, titleOf, pickup } from '@/lib/paintings/painting';
import { publicProfile } from '@/lib/profile/artist-profile';
import { cache } from 'react';

type Props = { params: Promise<{ id: string }> };
const getPainting = cache(publishedPaintingById);

export async function generateMetadata({ params }: Props) {
  const painting = await getPainting((await params).id);
  return pageMetadata(painting ? titleOf(painting) : 'Painting');
}

export default async function PaintingPage({ params }: Props) {
  const { brand: artistName } = await publicProfile();
  const { id } = await params;
  const p = await getPainting(id);
  if (!p) notFound();
  const size = dimensions(p);
  const price = priceOf(p);
  return (
    <section className="page-section">
      <Link className="text-link" href="/gallery">
        ← Back to the gallery
      </Link>
      <div className="detail">
        <Photos id={id} title={titleOf(p)} images={p.photo_ids ?? []} />
        <div>
          <p className="eyebrow">{artistName.toUpperCase()} · ORIGINAL PAINTING</p>
          <h1>{titleOf(p)}</h1>
          {p.collection && (
            <p>
              <Link
                className="text-link wrap-anywhere"
                href={`/gallery?collection=${p.collection.id}`}
              >
                {p.collection.name}
              </Link>
            </p>
          )}
          <span className={`status ${p.availability === 'sold' ? 'sold' : ''}`}>
            {p.availability === 'sold' ? 'Sold' : 'Available'}
          </span>
          <dl>
            {p.medium && (
              <>
                <dt>Medium</dt>
                <dd>{p.medium}</dd>
              </>
            )}
            {size && (
              <>
                <dt>Dimensions (W × H × D)</dt>
                <dd>{size}</dd>
              </>
            )}
            {price && (
              <>
                <dt>Price · USD</dt>
                <dd>{price}</dd>
              </>
            )}
          </dl>
          {p.description && <p className="description">{p.description}</p>}
          <p className="pickup">{pickup}</p>
        </div>
      </div>
    </section>
  );
}
