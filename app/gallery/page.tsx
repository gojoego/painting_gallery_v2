import Link from 'next/link';
import { pageMetadata } from '@/lib/metadata/page-metadata';
import { publishedPaintings } from '@/lib/gallery/gallery';
import { PaintingCard } from '@/components/painting-card';
import { pickup, type Collection } from '@/lib/paintings/painting';

export async function generateMetadata() {
  return pageMetadata('The gallery');
}

export default async function Gallery({ searchParams }: { searchParams: Promise<{ collection?: string }> }) {
  const all = await publishedPaintings();
  const { collection } = await searchParams;
  const choices = new Map<string, Collection>();
  for (const p of all) if (p.collection) choices.set(p.collection.id, p.collection);
  const selected = collection ? choices.get(collection) : undefined;
  const paintings = collection ? all.filter(p => p.collection?.id === collection) : all;
  return (
    <section className="collection page-section">
      <p className="eyebrow">THE COLLECTION</p>
      <h1 className="wrap-anywhere">{selected?.name ?? 'Original paintings'}</h1>
      <p className="intro whitespace-pre-wrap wrap-anywhere">{selected?.description || 'A work of art. A place in your everyday.'}</p>
      {(choices.size > 0 || collection) && (
        <div aria-label="Collections" role="navigation" className="my-6 flex flex-wrap gap-5">
          <Link href="/gallery" aria-current={!collection ? 'page' : undefined} className="aria-current:underline">All paintings</Link>
          {[...choices.values()].map(item => (
            <Link key={item.id} className="wrap-anywhere aria-current:underline" href={`/gallery?collection=${item.id}`}
              aria-current={collection === item.id ? 'page' : undefined}>{item.name}</Link>
          ))}
        </div>
      )}
      <div className="gallery-meta"><span>{paintings.length} {paintings.length === 1 ? 'painting' : 'paintings'}</span><span>{pickup}</span></div>
      {paintings.length ? <div className="gallery-grid">{paintings.map((p, index) => (
        <PaintingCard key={p.id} painting={p} loading={index < 3 ? 'eager' : 'lazy'} />
      ))}</div> :
        <div className="empty-state"><h3>{collection ? 'No paintings in this collection.' : 'A collection in the making.'}</h3>
          <Link href="/gallery" className="text-link">View all paintings</Link>
        </div>}
    </section>
  );
}
