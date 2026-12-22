import { adminMetadata } from '@/lib/metadata/page-metadata';
import { ArtworkView } from './artwork-view';
import Image from 'next/image';
import Link from 'next/link';
import { requireArtist } from '@/lib/db';
import { titleOf } from '@/lib/paintings/painting';
import type { Artwork } from '@/lib/paintings/artwork-dashboard';
import { Inactivity } from './inactivity';
import { retryCleanup } from './delete-painting';
import { createDraft } from './actions';
import { Button } from '@/components/ui/button';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return adminMetadata('Artist studio');
}
export default async function Admin({ searchParams }: { searchParams: Promise<{ deleted?: string; cleanup?: string }> }) {
  const db = await requireArtist();
  const [{ data, error }, collections, receipts] = await Promise.all([
    db.from('paintings')
      .select('id,title,medium,visibility,availability,price_cents,created_at,photo_path,featured,collection_id')
      .order('created_at', { ascending: false }).order('id', { ascending: true }),
    db.from('collections').select('id,name').order('name'),
    db.from('painting_lifecycle').select('painting_id,deleted_revision,pending_photos')
      .neq('pending_photos', '{}').order('painting_id'),
  ]);
  if (error) throw new Error('Unable to load paintings. Please try again.');
  if (collections.error) throw new Error('Unable to load collections.');
  const { deleted, cleanup } = await searchParams;
  const paintings = data ?? [];
  const summary = [
    ['Total paintings', paintings.length],
    ['Published', paintings.filter(p => p.visibility === 'published').length],
    ['Available', paintings.filter(p => p.availability === 'available').length],
    ['Sold', paintings.filter(p => p.availability === 'sold').length],
  ] as const;

  return (
    <section className="page-section">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[14px] leading-[1.6] tracking-[2.5px] uppercase">Private Studio</p>
        <Link
          href="/admin/profile"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 text-[16px] font-medium underline-offset-4 hover:underline! focus-visible:underline!"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="opacity-75">
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
          </svg>
          Artist profile
        </Link>
      </div>
      <div className="mb-[35px] flex flex-wrap items-center justify-between gap-3">
        <h1 className="mb-0!">Your paintings</h1>
        <Inactivity dashboard />
      </div>
      {deleted === 'yes' && <p role="status" className="success-message">Painting deleted.</p>}
      {deleted === 'cleanup' && <p role="alert" className="notice">Painting deleted. Photo cleanup could not be confirmed.</p>}
      {cleanup === 'done' && <p role="status">Photo cleanup completed for this painting.</p>}
      {cleanup === 'pending' && <p role="alert">Cleanup could not be confirmed. Check pending photos and retry.</p>}
      {receipts.error && <p role="alert">Unable to check pending photo cleanup. Reload to try again.</p>}
      {receipts.data?.map((receipt, index) => (
        <form key={receipt.painting_id} className="notice"
          action={retryCleanup.bind(null, receipt.painting_id, receipt.deleted_revision)}>
          <p>Deleted painting {index + 1} · Photos pending cleanup: {receipt.pending_photos.length}</p>
          <Button variant="outline">Retry photo cleanup for painting {index + 1}</Button>
        </form>
      ))}
      <dl aria-label="Collection summary" className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {summary.map(([label, count]) => (
          <div key={label} className="rounded-md border border-[#deded5] bg-[#f0efe9] px-4 py-3">
            <dt className="text-sm">{label}</dt>
            <dd className="mt-1 font-serif text-3xl">{count}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-6 flex flex-wrap gap-6">
        <Link href="/admin/order" className="text-link">Gallery order</Link>
        <Link href="/admin/collections" className="text-link">Manage collections</Link>
      </div>
      <ArtworkView
        collections={collections.data ?? []}
        create={<form action={createDraft}><Button>＋ Create a painting</Button></form>}
        items={paintings.map((p: Omit<Artwork, 'title'> & { title: string | null; photo_path: string | null; featured: boolean }) => ({
          id: p.id,
          collection_id: p.collection_id,
          title: titleOf(p),
          medium: p.medium,
          visibility: p.visibility,
          availability: p.availability,
          price_cents: p.price_cents,
          created_at: p.created_at,
          card: (
            <Link key={p.id} href={`/admin/paintings/${p.id}`} prefetch={false}>
              <span className="admin-list-thumbnail">
                {p.photo_path ? (
                  <Image src={`/artwork/${p.id}`} alt="" width={64} height={64} unoptimized />
                ) : 'No photo'}
              </span>
              <strong>{titleOf(p)}{p.featured && <span className="status ml-2">Featured</span>}</strong>
              <span className="status">{p.visibility}</span>
              <span>{p.availability === 'sold' ? 'Sold' : 'Available'} <span aria-hidden="true">↗</span></span>
            </Link>
          ),
        }))}
      >
        <div className="empty-state">
          <h2>Your next painting starts here.</h2>
          <p>Create a private draft. Add a photo and dimensions when you’re ready to publish.</p>
        </div>
      </ArtworkView>
    </section>
  );
}
