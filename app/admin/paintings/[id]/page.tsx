import { DeleteButton } from './delete-button';
import { Inactivity } from '../../inactivity';
import { adminMetadata } from '@/lib/page-metadata';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireArtist } from '@/lib/db';
import { titleOf } from '@/lib/painting';
import { PaintingForm } from './painting-form';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return adminMetadata('Edit painting');
}
export default async function Edit({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const db = await requireArtist();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await db.from('paintings').select('*').eq('id', id).single();
  if (error || !data) notFound();
  const collections = await db.from('collections').select('id,name').order('name');
  if (collections.error) throw new Error('Unable to load collections.');
  // Only opaque image IDs leave the server.
  const painting = { ...data, photo_path: null, secondary_paths: undefined };
  return (
    <section className="page-section editor">
      <Inactivity />
      <Link href="/admin" className="text-link">← Your paintings</Link>
      <p className="eyebrow">PRIVATE STUDIO · {data.visibility}</p>
      <h1>{titleOf(data)}</h1>
      <PaintingForm key={id} painting={painting} collections={collections.data ?? []} />
      <DeleteButton id={id} revision={data.revision} title={titleOf(data)} />
    </section>
  );
}
