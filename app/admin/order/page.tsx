import Link from 'next/link';
import { requireArtist } from '@/lib/db';
import { adminMetadata } from '@/lib/metadata/page-metadata';
import { Inactivity } from '../inactivity';
import { OrderForm } from './order-form';

export const generateMetadata = () => adminMetadata('Gallery order');

export default async function GalleryOrder({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const db = await requireArtist();
  const { data, error } = await db.from('paintings').select('id,title,revision')
    .eq('visibility', 'published').order('gallery_rank', { ascending: false })
    .order('created_at', { ascending: false }).order('id', { ascending: true });
  if (error) throw new Error('Unable to load gallery order.');
  return (
    <section className="page-section editor">
      <Inactivity />
      <Link href="/admin" className="text-link">← Your paintings</Link>
      <h1 className="mt-8">Gallery order</h1>
      <p>Drag a painting onto another position or use the move buttons. Newly published works appear first.</p>
      {data?.length ? <OrderForm key={data.map(p => p.revision).join()} items={data}
        saved={(await searchParams).saved === '1'} /> : <p className="empty-state">No published paintings yet.</p>}
    </section>
  );
}
